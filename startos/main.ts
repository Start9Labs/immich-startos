import { manifest as filebrowserManifest } from 'filebrowser-quantum-startos/startos/manifest'
import { manifest as nextcloudManifest } from 'nextcloud-startos/startos/manifest'
import { manifest as nextexplorerManifest } from 'nextexplorer-startos/startos/manifest'
import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { primaryUrl } from './primaryUrl'
import { sdk } from './sdk'
import {
  buildCoreDaemons,
  createCoreSubs,
  dropDependentKeys,
  enforceSystemConfigDefaults,
  ensureApiKey,
  existingApiKeyIds,
  FILEBROWSER_MOUNTPOINT,
  followRenamedVolumes,
  getPostgresEnv,
  immichApi,
  NEXTCLOUD_MOUNTPOINT,
  NEXTEXPLORER_MOUNTPOINT,
  SharedVolume,
  sharedVolumePath,
  withAdminApiKey,
  withDependentKeyLock,
} from './utils'

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Immich'))

  const postgresEnv = await getPostgresEnv(effects)

  // Excluding oneshot-written keys prevents their updates from restarting the stack.
  const store = await storeJson
    .read((s) => ({
      exposedSources: s.exposedSources,
      smtp: s.smtp,
    }))
    .const(effects)
  if (!store) throw new Error('store.json not found')

  const exposed = store.exposedSources
  const externalDomain = await primaryUrl.bestUsable(effects).const()
  const smtpStore = store.smtp

  let smtpCreds: {
    host: string
    port: number
    from: string
    username: string
    password: string | null | undefined
    secure: boolean
  } | null = null
  if (smtpStore && smtpStore.selection === 'system') {
    const sys = await sdk.getSystemSmtp(effects).const()
    if (sys)
      smtpCreds = {
        host: sys.host,
        port: sys.port,
        from: smtpStore.value.customFrom || sys.from,
        username: sys.username,
        password: sys.password,
        secure: sys.security === 'tls',
      }
  } else if (smtpStore && smtpStore.selection === 'custom') {
    const p = smtpStore.value.provider.value
    smtpCreds = {
      host: p.host,
      port: Number(p.security.value.port),
      from: p.from,
      username: p.username,
      password: p.password,
      secure: p.security.selection === 'tls',
    }
  }

  let serverMounts = sdk.Mounts.of().mountVolume({
    volumeId: 'upload',
    mountpoint: '/usr/src/app/upload',
    readonly: false,
    subpath: null,
  })

  if (exposed?.nextexplorer) {
    serverMounts = serverMounts.mountDependency<typeof nextexplorerManifest>({
      dependencyId: 'nextexplorer',
      volumeId: 'data',
      subpath: null,
      mountpoint: NEXTEXPLORER_MOUNTPOINT,
      readonly: true,
    })
  }
  if (exposed?.filebrowser) {
    serverMounts = serverMounts.mountDependency<typeof filebrowserManifest>({
      dependencyId: 'filebrowser',
      volumeId: 'data',
      subpath: null,
      mountpoint: FILEBROWSER_MOUNTPOINT,
      readonly: true,
    })
  }
  if (exposed?.nextcloud) {
    serverMounts = serverMounts.mountDependency<typeof nextcloudManifest>({
      dependencyId: 'nextcloud',
      volumeId: 'nextcloud',
      subpath: 'data',
      mountpoint: `${NEXTCLOUD_MOUNTPOINT}/data`,
      readonly: true,
    })
  }

  const subs = await createCoreSubs(effects, serverMounts)
  const { postgresSub, serverSub } = subs

  // Every granted shared volume is mounted under its name, read-only or
  // writable as granted. Granting, revoking, renaming or changing one re-runs
  // main.
  const granted = await sdk.getSharedVolumes(effects).const()
  const sharedVolumes: SharedVolume[] = []
  for (const { id, name, readonly } of granted) {
    const outcome = await serverSub.tryMountSharedVolume({
      id,
      mountpoint: sharedVolumePath(name),
      readonly,
    })
    sharedVolumes.push({ id, name, mounted: outcome.kind === 'mounted' })
  }

  return (
    buildCoreDaemons(
      effects,
      subs,
      postgresEnv,
      {
        name: i18n('Web Interface'),
        success: i18n('The web interface is ready'),
        failure: i18n('The web interface is not ready'),
      },
      () => followRenamedVolumes(effects, postgresSub, sharedVolumes),
    )
      // Writes system_metadata[system-config] directly rather than through
      // Immich's API, which is admin-key-gated and so unusable before sign-up.
      .addOneshot('enforce-defaults', {
        subcontainer: postgresSub,
        exec: {
          fn: async () => {
            await enforceSystemConfigDefaults(postgresSub, 'start')
            return null
          },
        },
        requires: ['postgres'],
      })
      .addOneshot('ensure-api-key', {
        subcontainer: serverSub,
        exec: {
          fn: async () => {
            await ensureApiKey(effects, postgresSub)
            return null
          },
        },
        requires: ['immich-server'],
      })
      // The action context can't see the mount, so the usernames are cached here
      // for its dropdown. Ordered after ensure-api-key: concurrent merges into
      // store.json can drop each other's key.
      .addOneshot('cache-nextcloud-users', {
        subcontainer: serverSub,
        exec: {
          fn: async () => {
            if (!exposed?.nextcloud) {
              await storeJson.merge(effects, { nextcloudUsers: [] })
              return null
            }
            const res = await serverSub.exec([
              'sh',
              '-c',
              'for d in /mnt/nextcloud/data/*/files; do [ -d "$d" ] && basename "$(dirname "$d")"; done',
            ])
            const users = res.stdout
              .toString()
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
            await storeJson.merge(effects, { nextcloudUsers: users })
            return null
          },
        },
        requires: ['immich-server', 'ensure-api-key'],
      })
      .addOneshot('reconcile-dependent-keys', {
        subcontainer: postgresSub,
        exec: {
          fn: () =>
            withDependentKeyLock(async () => {
              const installed = new Set(await sdk.getInstalledPackages(effects))
              await dropDependentKeys(
                effects,
                postgresSub,
                (k) => !installed.has(k.packageId),
              )
              const keyIds = (
                (await storeJson.read((s) => s.dependentKeys).once()) ?? []
              ).flatMap((k) => (k.keyId ? [k.keyId] : []))
              const live = new Set(await existingApiKeyIds(postgresSub, keyIds))
              await dropDependentKeys(
                effects,
                postgresSub,
                (k) => !!k.keyId && !live.has(k.keyId),
              )
              return null
            }),
        },
        requires: ['immich-server', 'cache-nextcloud-users'],
      })
      // A "disabled" SMTP selection deliberately leaves Immich's existing
      // credentials in place rather than clearing them.
      .addOneshot('apply-system-config', {
        subcontainer: serverSub,
        exec: {
          fn: async () => {
            if (!externalDomain && !smtpCreds) return null

            await withAdminApiKey(
              postgresSub,
              'startos-system-config',
              async ({ token }) => {
                const config = await immichApi<{
                  server?: { externalDomain?: string }
                  notifications?: { smtp?: unknown }
                }>('/admin/config', token)

                if (externalDomain) {
                  config.server = {
                    ...config.server,
                    externalDomain,
                  }
                }
                if (smtpCreds) {
                  config.notifications = {
                    ...config.notifications,
                    smtp: {
                      enabled: true,
                      from: smtpCreds.from,
                      replyTo: smtpCreds.from,
                      transport: {
                        host: smtpCreds.host,
                        port: smtpCreds.port,
                        secure: smtpCreds.secure,
                        username: smtpCreds.username,
                        password: smtpCreds.password || '',
                        ignoreCert: false,
                      },
                    },
                  }
                }

                await immichApi('/admin/config', token, {
                  method: 'PUT',
                  body: config,
                })
              },
            )

            return null
          },
        },
        requires: ['immich-server'],
      })
      .addHealthCheck('shared-volumes', () =>
        sharedVolumes.length
          ? {
              ready: {
                display: i18n('Shared Volumes'),
                // Decided when the volumes were mounted, so check once.
                gracePeriod: 0,
                trigger: async function* () {
                  yield
                },
                fn: () => {
                  const names = (mounted: boolean) =>
                    sharedVolumes
                      .filter((v) => v.mounted === mounted)
                      .map((v) => v.name)
                      .join(', ')
                  return names(false)
                    ? {
                        result: 'failure' as const,
                        message: i18n('Not available: ${names}', {
                          names: names(false),
                        }),
                      }
                    : {
                        result: 'success' as const,
                        message: i18n(
                          'Available under /mnt/volumes: ${names}',
                          { names: names(true) },
                        ),
                      }
                },
              },
              requires: [],
            }
          : null,
      )
  )
})
