import { healthFns } from '@start9labs/start-sdk'
import { isDeepStrictEqual } from 'util'
import { manifest as filebrowserManifest } from 'filebrowser-quantum-startos/startos/manifest'
import { manifest as nextcloudManifest } from 'nextcloud-startos/startos/manifest'
import { manifest as nextexplorerManifest } from 'nextexplorer-startos/startos/manifest'
import { storeJson, UploadLocation } from './fileModels/store.json'
import { i18n } from './i18n'
import { primaryUrl } from './primaryUrl'
import { sdk } from './sdk'
import {
  DERIVED_FILE_QUEUES,
  applyVolumeAliases,
  buildCoreDaemons,
  createCoreSubs,
  dropDependentKeys,
  enforceSystemConfigDefaults,
  ensureApiKey,
  existingApiKeyIds,
  FILEBROWSER_MOUNTPOINT,
  getPostgresEnv,
  immichApi,
  LOCAL_ORIGINALS_PATH,
  MEDIA_PATH,
  maskPhotoStoragePaths,
  moveOriginals,
  NEXTCLOUD_MOUNTPOINT,
  NEXTEXPLORER_MOUNTPOINT,
  ORIGINALS_FOLDERS,
  originalsPaths,
  PHOTO_STORAGE_PATH,
  sameLocation,
  SharedVolume,
  sharedVolumePath,
  sharedVolumeRoots,
  unsupportedPhotoStorageMessage,
  UploadStatus,
  uploadMoveOverlaps,
  uploadOverlapMessage,
  withAdminApiKey,
  withDependentKeyLock,
} from './utils'

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Immich'))

  const postgresEnv = await getPostgresEnv(effects)

  // Transfer completion invalidates mounts only after marker cleanup finishes.
  const store = await storeJson
    .read((s) => ({
      exposedSources: s.exposedSources,
      smtp: s.smtp,
      uploadLocation: s.uploadLocation,
      uploadAdoptionRevision: s.uploadAdoptionRevision,
      uploadSettled:
        !s.uploadTransfer && sameLocation(s.uploadApplied, s.uploadLocation),
      volumeAliases: s.volumeAliases,
      appliedVolumeAliases: s.appliedVolumeAliases,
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

  // An active transfer retains its mounts through marker cleanup.
  const uploadTo = store.uploadLocation
  const uploadFrom =
    (await storeJson.read((s) => s.uploadApplied).once()) ?? null
  const moving = !sameLocation(uploadFrom, uploadTo)
  const localOriginalsMounted =
    !store.uploadSettled && moving && uploadFrom === null && uploadTo !== null

  let serverMounts = sdk.Mounts.of().mountVolume({
    volume: sdk.volumes.upload,
    mountpoint: MEDIA_PATH,
    readonly: false,
    subpath: null,
  })
  // The shared folders are mounted over the local ones, so a move onto a
  // shared volume reaches the local originals through a second mount.
  if (localOriginalsMounted) {
    serverMounts = serverMounts.mountVolume({
      volume: sdk.volumes.upload,
      mountpoint: LOCAL_ORIGINALS_PATH,
      readonly: false,
      subpath: null,
    })
  }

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

  // Every granted shared volume is mounted under its root id, read-only or
  // writable as granted. Granting, revoking, renaming or changing one re-runs
  // main.
  const granted = sharedVolumeRoots(
    await sdk.getSharedVolumes(effects).const(),
    store.appliedVolumeAliases,
  )
  await storeJson.update(effects, (store) =>
    store
      ? {
          ...store,
          sharedVolumeNames: {
            ...store.sharedVolumeNames,
            ...Object.fromEntries(granted.map((v) => [v.root, v.name])),
          },
        }
      : null,
  )
  const sharedVolumes: SharedVolume[] = []
  // Missing mounts do not suspend Immich's trash retention.
  for (const { id, root, name, readonly } of granted) {
    const outcome = await serverSub.tryMountSharedVolume({
      id,
      mountpoint: sharedVolumePath(root),
      readonly,
    })
    sharedVolumes.push({ id, name, mounted: outcome.kind === 'mounted' })
  }

  const volumeOf = (location: UploadLocation) =>
    granted.find((v) => v.id === location?.volumeId)
  const uploadLabel = (location: UploadLocation) =>
    location
      ? (volumeOf(location)?.name ?? location.volumeId)
      : i18n("Immich's own storage")
  // Originals on Immich's own storage are under MEDIA_PATH, unless the shared
  // folders are about to be mounted over it.
  const uploadRoot = (location: UploadLocation) =>
    location
      ? `${PHOTO_STORAGE_PATH}/${sameLocation(location, uploadTo) ? 'to' : 'from'}`
      : uploadTo
        ? LOCAL_ORIGINALS_PATH
        : MEDIA_PATH

  // The volume holding the originals is the user's, and can be revoked,
  // switched to read-only or go offline; so can the one they are being moved
  // from. Without either, Immich would start on empty folders and report every
  // photo missing, so it is not started at all.
  const unavailableUploadVolume = [uploadTo, ...(moving ? [uploadFrom] : [])]
    .filter((location) => location !== null)
    .map((location) => {
      const grant = volumeOf(location)
      return !grant
        ? i18n(
            'Immich no longer has access to the shared volume that holds your photos and videos, so it is not running. Give it access again in StartOS.',
          )
        : grant.readonly
          ? i18n(
              'Immich has read-only access to ${name}, which holds your photos and videos, so it is not running. Change the access to read/write in StartOS.',
              { name: grant.name },
            )
          : !sharedVolumes.find((v) => v.id === grant.id)?.mounted
            ? i18n(
                '${name}, which holds your photos and videos, is not available, so Immich is not running. It starts once the volume is available again.',
                { name: grant.name },
              )
            : null
    })
    .find((problem) => problem !== null)
  const uploadTarget = volumeOf(uploadTo)
  const unsupportedTarget = unsupportedPhotoStorageMessage(uploadTarget)
  const resumingUnsupportedTransfer = unsupportedTarget
    ? await storeJson.read((s) => s.uploadTransfer !== null).const(effects)
    : false
  const uploadProblem = uploadMoveOverlaps(uploadFrom, uploadTo)
    ? uploadOverlapMessage()
    : !resumingUnsupportedTransfer && unsupportedTarget
      ? unsupportedTarget
      : unavailableUploadVolume
  if (uploadProblem) {
    return sdk.Daemons.of(effects).addHealthCheck('upload-location', {
      ready: {
        display: i18n('Photo Storage'),
        gracePeriod: 0,
        trigger: async function* () {
          yield
        },
        fn: () => ({ result: 'failure', message: uploadProblem }),
      },
      requires: [],
    })
  }

  // Only originals folders are masked; their siblings remain library sources.
  const storageFolders = [uploadTo, ...(moving ? [uploadFrom] : [])].filter(
    (location) => location !== null,
  )
  for (const location of storageFolders) {
    const inVolume = `${sharedVolumePath(volumeOf(location)!.root)}/${location.subpath}`
    const originals = originalsPaths(inVolume)
    await serverSub.execFail(['mkdir', '-p', ...originals])
    if (!store.uploadSettled) {
      const outcome = await serverSub.tryMountSharedVolume({
        id: location.volumeId,
        subpath: location.subpath,
        mountpoint: uploadRoot(location),
        readonly: false,
      })
      if (outcome.kind !== 'mounted')
        throw new Error(`Shared volume ${location.volumeId} went away`)
    }
    await maskPhotoStoragePaths(serverSub, originals)
  }

  // The two folders of originals come from the shared volume. Everything else
  // under MEDIA_PATH stays on the `upload` volume.
  if (uploadTo) {
    for (const folder of ORIGINALS_FOLDERS) {
      const outcome = await serverSub.tryMountSharedVolume({
        id: uploadTo.volumeId,
        subpath: `${uploadTo.subpath}/${folder}`,
        mountpoint: `${MEDIA_PATH}/${folder}`,
        readonly: false,
      })
      if (outcome.kind !== 'mounted')
        throw new Error(`Shared volume ${uploadTo.volumeId} went away`)
    }
  }
  const uploadStatus: UploadStatus = { result: 'loading', message: '' }
  const aliasesPending = !isDeepStrictEqual(
    store.volumeAliases,
    store.appliedVolumeAliases,
  )
  const aliasStatus: healthFns.HealthCheckResult = {
    result: 'loading',
    message: i18n('Applying shared volume reattachment'),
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
      async (abort) => {
        Object.assign(
          aliasStatus,
          await applyVolumeAliases(
            effects,
            postgresSub,
            granted,
            store.appliedVolumeAliases,
            abort,
          ),
        )
        await moveOriginals(
          effects,
          serverSub,
          {
            from: uploadFrom,
            to: uploadTo,
            target: uploadTarget,
            root: uploadRoot,
            label: uploadLabel,
          },
          uploadStatus,
          abort,
        )
        if (!store.uploadSettled)
          throw new Error(
            'Photo storage completed; waiting for main to remount',
          )
      },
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
      .addOneshot('regenerate-derived-files', {
        subcontainer: serverSub,
        exec: {
          fn: async () => {
            if (!(await storeJson.read((s) => s.regenerateDerivedFiles).once()))
              return null
            await withAdminApiKey(
              postgresSub,
              'startos-regenerate',
              async ({ token }) => {
                for (const queue of DERIVED_FILE_QUEUES) {
                  await immichApi(`/jobs/${queue}`, token, {
                    method: 'PUT',
                    body: { command: 'start', force: true },
                  })
                }
              },
            )
            await storeJson.merge(effects, { regenerateDerivedFiles: false })
            return null
          },
        },
        requires: ['immich-server', 'reconcile-dependent-keys'],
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
      .addHealthCheck('volume-reattachment', () =>
        aliasesPending
          ? {
              ready: {
                display: i18n('Reattach Shared Volume'),
                gracePeriod: 0,
                fn: () => ({ ...aliasStatus }),
              },
              requires: [],
            }
          : null,
      )
      .addHealthCheck('upload-location', () =>
        uploadTo || moving
          ? {
              ready: {
                display: i18n('Photo Storage'),
                fn: () => ({ ...uploadStatus }),
              },
              requires: [],
            }
          : null,
      )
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
                        message: i18n('Available: ${names}', {
                          names: names(true),
                        }),
                      }
                },
              },
              requires: [],
            }
          : null,
      )
  )
})
