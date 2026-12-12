import { healthFns, T, utils } from '@start9labs/start-sdk'
import { createHash, randomBytes } from 'crypto'
import { posix } from 'path'
import { isDeepStrictEqual } from 'util'
import {
  DependentKey,
  storeJson,
  UploadLocation,
} from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'

export const uiPort = 2283 as const

export const asMessage = (e: unknown) =>
  e instanceof Error ? e.message : String(e)

// Host ids (the sdk.MultiHost.of groups) — distinct from the interface ids exported on them.
export const uiHostId = 'ui-multi'
export const uiInterfaceId = 'ui'

export const NEXTEXPLORER_MOUNTPOINT = '/mnt/nextexplorer' as const
export const FILEBROWSER_MOUNTPOINT = '/mnt/filebrowser' as const
export const NEXTCLOUD_MOUNTPOINT = '/mnt/nextcloud' as const

export const externalFolderPattern = new RegExp(
  '^(\\.|[a-zA-Z0-9_ -][a-zA-Z0-9_ .-]*|([a-zA-Z0-9_ .-][a-zA-Z0-9_ -]+\\.*)+)(/[a-zA-Z0-9_ -][a-zA-Z0-9_ .-]*|/([a-zA-Z0-9_ .-][a-zA-Z0-9_ -]+\\.*)+)*/?$',
)

// Where a shared volume appears in the server container. Immich records
// absolute paths, so the path carries the volume's stable id, never its name.
export const SHARED_VOLUMES_MOUNTPOINT = '/mnt/volumes' as const
export const sharedVolumePath = (id: string) =>
  `${SHARED_VOLUMES_MOUNTPOINT}/${id}`

function unaliasedSharedVolumeRoot(
  id: string,
  aliases: Record<string, string>,
) {
  let root = id
  while (Object.prototype.hasOwnProperty.call(aliases, root))
    root = `original-${root}`
  return root
}

/**
 * Persisted bindings select the storage at each logical root across grant changes.
 * Regranting an original never displaces its selected replacement.
 * Displaced originals use original- roots outside the native GUID namespace.
 */
export function sharedVolumeRoots<V extends { id: string }>(
  granted: V[],
  aliases: Record<string, string>,
): (V & { root: string })[] {
  const replacements = new Map<string, string>(
    Object.entries(aliases).map(([root, id]) => [id, root]),
  )
  return granted.map((v) => ({
    ...v,
    root: replacements.get(v.id) ?? unaliasedSharedVolumeRoot(v.id, aliases),
  }))
}

// Null for a path outside every shared volume.
export function splitSharedVolumePath(
  path: string,
): { segment: string; rest: string } | null {
  const m = posix
    .normalize(path)
    .match(new RegExp(`^${SHARED_VOLUMES_MOUNTPOINT}/([^/]+)(/.*)?$`, 's'))
  return m ? { segment: m[1], rest: m[2] ?? '' } : null
}
export type SharedVolume = { id: string; name: string; mounted: boolean }

export const POSTGRES_PATH = '/var/lib/postgresql' as const
export const POSTGRES_DB = 'immich' as const
export const POSTGRES_USER = 'postgres' as const

export function getPostgresSub(effects: T.Effects) {
  return sdk.SubContainer.of(
    effects,
    { imageId: 'postgres' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.db,
      mountpoint: POSTGRES_PATH,
      readonly: false,
      subpath: null,
    }),
    'postgres',
  )
}

export async function getPostgresEnv(effects: T.Effects) {
  const password = await storeJson
    .read((s) => s.postgresPassword)
    .const(effects)
  if (!password) throw new Error('Postgres password not found in store')
  return {
    POSTGRES_DB,
    POSTGRES_USER,
    POSTGRES_PASSWORD: password,
    POSTGRES_INITDB_ARGS: '--data-checksums',
  }
}

export function getImmichEnv(
  postgresEnv: Awaited<ReturnType<typeof getPostgresEnv>>,
) {
  return {
    DB_HOSTNAME: 'localhost',
    DB_USERNAME: postgresEnv.POSTGRES_USER,
    DB_PASSWORD: postgresEnv.POSTGRES_PASSWORD,
    DB_DATABASE_NAME: postgresEnv.POSTGRES_DB,
    REDIS_HOSTNAME: 'localhost',
    IMMICH_MACHINE_LEARNING_URL: 'http://localhost:3003',
  }
}

export function getRandomPassword() {
  return utils.getDefaultString({
    charset: 'a-z,A-Z,0-9',
    len: 24,
  })
}

export const serverMounts = sdk.Mounts.of().mountVolume({
  volume: sdk.volumes.upload,
  mountpoint: '/usr/src/app/upload',
  readonly: false,
  subpath: null,
})

export const dbMounts = sdk.Mounts.of().mountVolume({
  volume: sdk.volumes.db,
  mountpoint: POSTGRES_PATH,
  readonly: false,
  subpath: null,
})

/**
 * Create the four subcontainers that make up a running Immich stack:
 * postgres, valkey, immich-ml, immich-server. Both `initializeImmich`
 * (install-time) and `main` (runtime) use these; only the server mounts
 * differ (install uses upload-only; main optionally adds external-library
 * mounts).
 */
export async function createCoreSubs(
  effects: T.Effects,
  serverMountsArg: Parameters<typeof sdk.SubContainer.of>[2],
) {
  return {
    postgresSub: getPostgresSub(effects),
    valkeySub: sdk.SubContainer.of(
      effects,
      { imageId: 'valkey' },
      sdk.Mounts.of(),
      'valkey',
    ),
    mlSub: sdk.SubContainer.of(
      effects,
      { imageId: 'immich-ml' },
      sdk.Mounts.of().mountVolume({
        volume: sdk.volumes['model-cache'],
        mountpoint: '/cache',
        readonly: false,
        subpath: null,
      }),
      'immich-ml',
    ),
    serverSub: sdk.SubContainer.of(
      effects,
      { imageId: 'immich-server' },
      serverMountsArg,
      'immich-server',
    ),
  }
}

export type CoreSubs = Awaited<ReturnType<typeof createCoreSubs>>

/**
 * Build a Daemons chain with the four core daemons wired up with their
 * ready-checks and requires ordering. Callers append their own oneshots
 * (and `.runUntilSuccess()` for install, or return for main).
 */
export function buildCoreDaemons(
  effects: T.Effects,
  subs: CoreSubs,
  postgresEnv: Awaited<ReturnType<typeof getPostgresEnv>>,
  serverReadyDisplay: { name: string; success: string; failure: string } | null,
  beforeServer?: (abort: AbortSignal) => Promise<void>,
) {
  return sdk.Daemons.of(effects)
    .addDaemon('postgres', {
      subcontainer: subs.postgresSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: postgresEnv,
      },
      ready: {
        display: null,
        fn: async () => {
          const { exitCode } = await subs.postgresSub.exec([
            'pg_isready',
            '-U',
            postgresEnv.POSTGRES_USER,
            '-h',
            'localhost',
            // 3s (the default) is short for a busy postgres; exec's cap is 30s.
            '-t',
            '15',
          ])
          return exitCode === 0
            ? { result: 'success', message: null }
            : { result: 'failure', message: '' }
        },
      },
      requires: [],
    })
    .addDaemon('valkey', {
      subcontainer: subs.valkeySub,
      exec: {
        command: [
          'valkey-server',
          '--bind',
          '127.0.0.1',
          '-::1',
          '--protected-mode',
          'yes',
        ],
      },
      ready: {
        display: null,
        fn: async () => {
          const res = await subs.valkeySub.exec(['valkey-cli', 'ping'])
          return res.stdout.toString().trim() === 'PONG'
            ? { message: '', result: 'success' }
            : { message: res.stdout.toString().trim(), result: 'failure' }
        },
      },
      requires: [],
    })
    .addDaemon('immich-ml', {
      subcontainer: subs.mlSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: { MACHINE_LEARNING_MODEL_REVISION: 'v2' },
        runAsInit: true,
      },
      ready: {
        display: null,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, 3003, {
            successMessage: '',
            errorMessage: '',
            timeout: 10_000,
          }),
      },
      requires: [],
    })
    .addOneshot('before-server', {
      // Runs with the database up and Immich down, the one point where the paths
      // Immich has recorded can be rewritten without it reading them halfway.
      subcontainer: subs.postgresSub,
      exec: {
        fn: async (_, abort) => {
          await beforeServer?.(abort)
          return null
        },
      },
      requires: ['postgres'],
    })
    .addDaemon('immich-server', {
      subcontainer: subs.serverSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: getImmichEnv(postgresEnv),
        runAsInit: true,
      },
      ready: {
        display: serverReadyDisplay?.name ?? null,
        gracePeriod: 40000,
        // The default 1s budget for reading four procfs files is exceeded on a
        // loaded board, which surfaces as a spurious "not ready" to the user.
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, uiPort, {
            successMessage: serverReadyDisplay?.success ?? '',
            errorMessage: serverReadyDisplay?.failure ?? '',
            timeout: 10_000,
          }),
      },
      requires: ['postgres', 'valkey', 'before-server'],
    })
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

type PgExecSub = {
  execFail(
    cmd: string[],
    opts?: {
      env?: Record<string, string>
      timeout?: number | null
      abort?: AbortSignal
    },
  ): Promise<{ stdout: string | Buffer }>
}

function psqlCmd(sql: string, quiet = false): string[] {
  const base = [
    'psql',
    '-U',
    POSTGRES_USER,
    '-d',
    POSTGRES_DB,
    '-h',
    'localhost',
  ]
  if (quiet) base.push('-t', '-A')
  return [...base, '-c', sql]
}

/**
 * Returns true iff an admin user row exists in the `user` table.
 * Used to skip work that requires an admin API key before the user has
 * completed Immich's initial sign-up flow.
 */
export async function hasAdmin(
  pgSub: PgExecSub,
  pgEnv?: Record<string, string>,
): Promise<boolean> {
  const res = await pgSub.execFail(
    psqlCmd('SELECT 1 FROM "user" WHERE "isAdmin" = true LIMIT 1', true),
    pgEnv ? { env: pgEnv } : undefined,
  )
  return res.stdout.toString().trim() === '1'
}

/**
 * Upserts StartOS's defaults into `system_metadata[system-config]` via direct
 * DB write. No admin and no running API are required.
 * The `/system-config` API needs an admin key, and `IMMICH_CONFIG_FILE` would lock the admin UI.
 *
 * `newVersionCheck` is reasserted on every start. `backup.database` is the
 * admin's to turn back on, so only `install` writes it.
 *
 * No-ops while `system_metadata` doesn't exist yet: Immich's `InitialMigration`
 * creates it during `immich-server` startup, which is why install runs the full
 * stack before calling this.
 *
 * This bypasses Immich's update API and depends on its schema staying stable,
 * so re-verify the system_metadata shape on every upstream version bump.
 */
export async function enforceSystemConfigDefaults(
  pgSub: PgExecSub,
  kind: 'install' | 'start',
  pgEnv?: Record<string, string>,
): Promise<void> {
  const tableCheck = await pgSub.execFail(
    psqlCmd("SELECT to_regclass('public.system_metadata')", true),
    pgEnv ? { env: pgEnv } : undefined,
  )
  if (tableCheck.stdout.toString().trim() === '') return

  const initial =
    kind === 'install'
      ? '{"newVersionCheck":{"enabled":false},"backup":{"database":{"enabled":false}}}'
      : '{"newVersionCheck":{"enabled":false}}'

  // Shallow-merge at each level preserves unrelated sibling keys that the
  // user (or Immich itself) may have written.
  const backupMerge =
    kind === 'install'
      ? `
      || jsonb_build_object('backup',
           COALESCE(system_metadata.value->'backup', '{}'::jsonb)
           || jsonb_build_object('database',
                COALESCE(system_metadata.value->'backup'->'database', '{}'::jsonb)
                || '{"enabled":false}'::jsonb))`
      : ''

  const sql = `
    INSERT INTO system_metadata (key, value)
    VALUES ('system-config', '${initial}'::jsonb)
    ON CONFLICT (key) DO UPDATE SET value = system_metadata.value
      || jsonb_build_object('newVersionCheck',
           COALESCE(system_metadata.value->'newVersionCheck', '{}'::jsonb)
           || '{"enabled":false}'::jsonb)${backupMerge}
  `
  await pgSub.execFail(psqlCmd(sql), pgEnv ? { env: pgEnv } : undefined)
}

// Immich's media folder, and the two folders in it that hold originals. Only
// these two move to a shared volume: thumbnails, transcodes, profile pictures
// and Immich's own database dumps stay on the `upload` volume.
export const MEDIA_PATH = '/usr/src/app/upload' as const
export const ORIGINALS_FOLDERS = ['library', 'upload'] as const
// Backup exclusions, relative to MEDIA_PATH, for files Immich derives from the
// originals. Each folder keeps the `.immich` marker Immich's startup requires;
// `-MP.mp4` motion-photo videos in encoded-video are originals.
export const DERIVED_FILE_EXCLUDES = [
  '/thumbs/*/',
  '/encoded-video/**[0-9a-f].mp4',
]
// Immich job queues that rebuild what DERIVED_FILE_EXCLUDES leaves out.
export const DERIVED_FILE_QUEUES = ['thumbnailGeneration', 'videoConversion']
// The `upload` volume a second time, mounted while originals are being moved
// onto a shared volume: the shared folders are mounted over MEDIA_PATH's, which
// hides what is to be moved.
export const LOCAL_ORIGINALS_PATH = '/mnt/startos-upload' as const
// Transfer contexts alone expose storage roots outside the protected media path.
export const PHOTO_STORAGE_PATH = '/mnt/startos-photo-storage' as const
// The read-only source for hidden originals folders.
export const EMPTY_FOLDER_SUBPATH = '.startos-empty' as const

/** Originals folder paths beneath a storage root. */
export const originalsPaths = (root: string) =>
  ORIGINALS_FOLDERS.map((folder) => posix.join(root, folder))

/** Replaces folder views with empty read-only mounts. */
export async function maskPhotoStoragePaths(
  serverSub: CoreSubs['serverSub'],
  paths: string[],
): Promise<void> {
  if (!paths.length) return
  await serverSub.execFail([
    'mkdir',
    '-p',
    `${MEDIA_PATH}/${EMPTY_FOLDER_SUBPATH}`,
  ])
  let mounts = sdk.Mounts.of()
  for (const mountpoint of paths)
    mounts = mounts.mountVolume({
      volume: sdk.volumes.upload,
      subpath: EMPTY_FOLDER_SUBPATH,
      mountpoint,
      readonly: true,
    })
  await serverSub.mount(mounts)
}

export const normalizeUploadSubpath = (subpath: string) =>
  posix.normalize(subpath).replace(/\/$/, '')

export const sameLocation = (a: UploadLocation, b: UploadLocation) =>
  a?.volumeId === b?.volumeId &&
  normalizeUploadSubpath(a?.subpath ?? '.') ===
    normalizeUploadSubpath(b?.subpath ?? '.')

/** Whether relocation intersects the same volume's originals subtrees. */
export function uploadMoveOverlaps(
  from: UploadLocation,
  to: UploadLocation,
): boolean {
  if (!from || !to || from.volumeId !== to.volumeId || sameLocation(from, to))
    return false
  const source = originalsPaths(normalizeUploadSubpath(from.subpath))
  const destination = originalsPaths(normalizeUploadSubpath(to.subpath))
  const contains = (parent: string, child: string) =>
    child === parent || child.startsWith(`${parent}/`)
  return source.some((a) =>
    destination.some((b) => contains(a, b) || contains(b, a)),
  )
}

type PhotoStorageGrant = Pick<T.GrantedSharedVolume, 'kind' | 'name'>

/** Whether photo storage may live on the volume. Network volumes refuse the mtime Immich sets on each upload. */
export const holdsPhotoStorage = (volume: Pick<PhotoStorageGrant, 'kind'>) =>
  volume.kind !== 'network'

export function unsupportedPhotoStorageMessage(
  volume: PhotoStorageGrant | undefined,
) {
  if (!volume || holdsPhotoStorage(volume)) return null
  return i18n(
    '${name}, chosen for your photos and videos, is a network share, so Immich is not running. Immich cannot keep uploads on a network share. Run Set Photo Storage Location and choose another place.',
    { name: volume.name },
  )
}

export const uploadOverlapMessage = () =>
  i18n(
    'The source and destination originals overlap. Choose a different photo storage folder.',
  )

export type UploadStatus = {
  result: 'loading' | 'success' | 'failure'
  message: string
}

// The destination marker survives source cleanup until the applied state is durable.
const MOVE_ORIGINALS = `
set -e
SRC="$1"; DST="$2"; TOKEN="$3"; MARK="$DST/.startos-moving"
list() { (cd "$1" && find . -type f -printf '%s %p\\n' | sort); }
mkdir -p "$DST"
if [ -e "$MARK" ]; then
  if [ "$(cat "$MARK")" != "$TOKEN" ]; then echo NOT_EMPTY; exit 3; fi
else
  for f in ${ORIGINALS_FOLDERS.join(' ')}; do
    if [ -d "$DST/$f" ] && [ -n "$(find "$DST/$f" -mindepth 1 ! -name .immich -print -quit)" ]; then
      echo NOT_EMPTY; exit 3
    fi
  done
  if [ "$(df --output=source "$SRC" | tail -1)" != "$(df --output=source "$DST" | tail -1)" ]; then
    need=$(for f in ${ORIGINALS_FOLDERS.join(' ')}; do find "$SRC/$f" -type f -printf '%s\\n' 2>/dev/null; done | awk '{s+=$1} END {printf "%.0f", s}')
    avail=$(df -B1 --output=avail "$DST" | tail -1 | tr -d ' ')
    if [ "$need" -gt "$avail" ]; then echo "NO_SPACE $need $avail"; exit 4; fi
  fi
  printf '%s' "$TOKEN" > "$MARK.$TOKEN"
  mv -n -T "$MARK.$TOKEN" "$MARK"
  if [ "$(cat "$MARK")" != "$TOKEN" ]; then echo NOT_EMPTY; exit 3; fi
fi
# A destination without metadata ownership, such as CIFS, receives the data only.
PRESERVE=--preserve=mode,timestamps
PROBE="$DST/.startos-probe.$TOKEN"
: > "$PROBE"
{ touch -m -d @0 "$PROBE" && chmod 0640 "$PROBE"; } 2>/dev/null || PRESERVE=
rm -f "$PROBE"
for f in ${ORIGINALS_FOLDERS.join(' ')}; do
  mkdir -p "$SRC/$f" "$DST/$f"
  cp -R $PRESERVE "$SRC/$f/." "$DST/$f/"
  list "$SRC/$f" > /tmp/startos-src; list "$DST/$f" > /tmp/startos-dst
  if [ -n "$(comm -23 /tmp/startos-src /tmp/startos-dst | head -1)" ]; then echo MISMATCH; exit 5; fi
done
sync
for f in ${ORIGINALS_FOLDERS.join(' ')}; do find "$SRC/$f" -mindepth 1 -delete; done
rm -f /tmp/startos-src /tmp/startos-dst
echo MOVED
`

type ExecSub = {
  exec(
    cmd: string[],
    opts?: { timeout?: number | null; abort?: AbortSignal },
  ): Promise<{
    exitCode: number | null
    stdout: string | Buffer
    stderr: string | Buffer
  }>
}

/**
 * Completes the recorded transfer before the server starts or another location is chosen.
 * The transfer ID binds partial destination data to its source and destination.
 * Applied state becomes durable before the retry marker is removed.
 * Only Immich may modify the originals folders during relocation.
 * Same-volume originals subtrees cannot intersect during relocation.
 * Only an existing journal can authorize a transfer to a network volume.
 * Call in the server's subcontainer with the server down.
 */
export async function moveOriginals(
  effects: T.Effects,
  serverSub: ExecSub,
  move: {
    from: UploadLocation
    to: UploadLocation
    target: PhotoStorageGrant | undefined
    // Available only while copy or transfer cleanup is pending.
    root: (location: UploadLocation) => string
    // What to call a location in a message.
    label: (location: UploadLocation) => string
  },
  status: UploadStatus,
  abort: AbortSignal,
): Promise<void> {
  const { from, to, target, root, label } = move
  const settled = () => {
    status.result = 'success'
    status.message = i18n('Photos and videos are stored on ${name}', {
      name: label(to),
    })
  }
  abort.throwIfAborted()
  if (uploadMoveOverlaps(from, to)) {
    status.result = 'failure'
    status.message = uploadOverlapMessage()
    throw new Error(status.message)
  }
  await storeJson.update(effects, (store) => {
    if (!store || !sameLocation(store.uploadLocation, to))
      throw new Error('Photo storage selection changed')
    if (store.uploadTransfer || sameLocation(store.uploadApplied, to))
      return store
    if (!sameLocation(store.uploadApplied, from))
      throw new Error('Photo storage source changed')
    const targetProblem = unsupportedPhotoStorageMessage(target)
    if (targetProblem) {
      status.result = 'failure'
      status.message = targetProblem
      throw new Error(targetProblem)
    }
    return {
      ...store,
      uploadTransfer: { id: randomBytes(16).toString('hex'), from, to },
    }
  })
  const current = await storeJson.read().once()
  if (!current || !sameLocation(current.uploadLocation, to))
    throw new Error('Photo storage selection changed')
  const transfer = current.uploadTransfer
  if (!transfer) return settled()
  if (!sameLocation(transfer.to, to))
    throw new Error('Photo storage transfer destination changed')

  const failureMessage = i18n(
    'Moving your photos and videos to ${name} was interrupted. Immich will resume the recorded move before starting. The service log has the details.',
    { name: label(to) },
  )
  if (!sameLocation(current.uploadApplied, to)) {
    if (!sameLocation(transfer.from, from))
      throw new Error('Photo storage transfer source changed')
    status.result = 'loading'
    status.message = i18n(
      'Moving your photos and videos to ${name}. Immich starts when this is done; a large library can take hours.',
      { name: label(to) },
    )
    console.info(`Moving originals: ${root(from)} -> ${root(to)}`)
    abort.throwIfAborted()
    const res = await serverSub.exec(
      [
        'sh',
        '-c',
        MOVE_ORIGINALS,
        'move-originals',
        root(from),
        root(to),
        transfer.id,
      ],
      { timeout: null, abort },
    )
    const out = res.stdout.toString().trim().split('\n').pop() ?? ''
    if (res.exitCode !== 0 || out !== 'MOVED') {
      const gib = (bytes: string) => (Number(bytes) / 2 ** 30).toFixed(1)
      const [code, need, avail] = out.split(' ')
      if (code === 'NOT_EMPTY' || code === 'NO_SPACE') {
        await storeJson.update(effects, (store) =>
          store?.uploadTransfer?.id === transfer.id
            ? { ...store, uploadTransfer: null }
            : store,
        )
      }
      status.result = 'failure'
      status.message =
        code === 'NOT_EMPTY'
          ? i18n(
              'The folder chosen on ${name} already has photos in it, so nothing was moved. Run Set Photo Storage Location and choose an empty folder.',
              { name: label(to) },
            )
          : code === 'NO_SPACE'
            ? i18n(
                '${name} has ${avail} GiB free and your photos and videos need ${need} GiB, so nothing was moved. Free up space, or run Set Photo Storage Location to choose another place.',
                { name: label(to), avail: gib(avail), need: gib(need) },
              )
            : failureMessage
      console.error(
        `Moving originals failed (${res.exitCode}): ${out} ${res.stderr.toString().trim()}`,
      )
      throw new Error(status.message)
    }
    abort.throwIfAborted()
    await storeJson.update(effects, (store) => {
      if (store?.uploadTransfer?.id !== transfer.id)
        throw new Error('Photo storage transfer changed')
      return { ...store, uploadApplied: to }
    })
  }

  const cleanup = await serverSub.exec(
    [
      'sh',
      '-c',
      'set -e; sync; MARK="$1/.startos-moving"; if [ -e "$MARK" ]; then [ "$(cat "$MARK")" = "$2" ]; rm -f "$MARK"; fi; rm -f "$1/.startos-moving.$2"; sync',
      'finish-originals',
      root(to),
      transfer.id,
    ],
    { timeout: null, abort },
  )
  if (cleanup.exitCode !== 0) {
    status.result = 'failure'
    status.message = failureMessage
    throw new Error(status.message)
  }
  await storeJson.update(effects, (store) =>
    store?.uploadTransfer?.id === transfer.id
      ? { ...store, uploadTransfer: null }
      : store,
  )
  console.info(`Moved originals: ${root(to)}`)
  settled()
}

const sharedVolumePrefixSql = (column: string, root: string) =>
  `(lower(${column}) = lower(${root}) OR lower(left(${column}, char_length(${root} || '/'))) = lower(${root} || '/'))`

/**
 * Logical roots referenced by library paths or assets, including trash.
 * Immich stores canonical asset paths; library import paths need normalization.
 */
export async function occupiedSharedVolumes(
  pgSub: PgExecSub,
  roots: string[],
  options?: { env?: Record<string, string>; abort?: AbortSignal },
): Promise<string[]> {
  if (!roots.length) return []
  const candidates = roots
    .map(
      (root) => `(${sqlLiteral(root)}, ${sqlLiteral(sharedVolumePath(root))})`,
    )
    .join(', ')
  const res = await pgSub.execFail(
    psqlCmd(
      `
      WITH candidates (id, root) AS (VALUES ${candidates})
      SELECT json_build_object(
        'assetRoots', (SELECT COALESCE(json_agg(c.id), '[]') FROM candidates AS c
          WHERE EXISTS (SELECT 1 FROM asset
            WHERE "libraryId" IS NOT NULL
              AND ${sharedVolumePrefixSql('"originalPath"', 'c.root')})),
        'imports', (SELECT COALESCE(json_agg("importPaths"), '[]') FROM library)
      )
      `,
      true,
    ),
    { ...options, timeout: null },
  )
  const data: { assetRoots: string[]; imports: string[][] } = JSON.parse(
    res.stdout.toString(),
  )
  const imports = new Set(
    data.imports
      .flat()
      .map((path) => splitSharedVolumePath(path)?.segment.toLowerCase()),
  )
  return [
    ...new Set([
      ...data.assetRoots,
      ...roots.filter((root) => imports.has(root.toLowerCase())),
    ]),
  ]
}

/** Physical volumes reserved by requested or applied bindings. */
export function reservedVolumeAliasTargets(
  requested: Record<string, string>,
  applied: Record<string, string>,
): Set<string> {
  return new Set([...Object.values(requested), ...Object.values(applied)])
}

/**
 * Applies requested bindings only when vacated roots have no library or asset records.
 * Failures retain the request and the mounted bindings.
 * Committing bindings requires main to remount before the server starts.
 * Call with PostgreSQL up and the server down.
 */
export async function applyVolumeAliases(
  effects: T.Effects,
  pgSub: PgExecSub,
  granted: { id: string; name: string }[],
  mountedAliases: Record<string, string>,
  abort: AbortSignal,
): Promise<healthFns.HealthCheckResult> {
  abort.throwIfAborted()
  const restartRequired = new Error(
    'Shared volume configuration changed; waiting for main to restart',
  )
  const state = await storeJson
    .read((s) => ({
      requested: s.volumeAliases,
      applied: s.appliedVolumeAliases,
    }))
    .once()
  if (!state || !isDeepStrictEqual(state.applied, mountedAliases))
    throw restartRequired
  if (isDeepStrictEqual(state.requested, state.applied))
    return { result: 'disabled', message: '' }

  const mounted = sharedVolumeRoots(granted, mountedAliases)
  const requestedRoots = new Set(
    sharedVolumeRoots(granted, state.requested).map((v) => v.root),
  )
  const vacated = mounted.filter((v) => !requestedRoots.has(v.root))
  let occupied: Set<string>
  try {
    occupied = new Set(
      await occupiedSharedVolumes(
        pgSub,
        vacated.map((v) => v.root),
        { abort },
      ),
    )
  } catch (error) {
    abort.throwIfAborted()
    console.error(
      `Applying shared volume bindings failed; request retained: ${asMessage(error)}`,
    )
    return {
      result: 'failure',
      message: i18n(
        'Shared volume reattachment could not be applied. Restart Immich to retry or choose another replacement. See the service log for details.',
      ),
    }
  }
  if (occupied.size)
    return {
      result: 'failure',
      message: i18n(
        'Reattachment was not applied. Indexed paths still use ${names}. Choose another replacement.',
        {
          names: vacated
            .filter((v) => occupied.has(v.root))
            .map((v) => v.name)
            .join(', '),
        },
      ),
    }

  await storeJson.update(effects, (store) => {
    abort.throwIfAborted()
    if (
      !store ||
      !isDeepStrictEqual(store.appliedVolumeAliases, mountedAliases) ||
      !isDeepStrictEqual(store.volumeAliases, state.requested)
    )
      throw restartRequired
    return { ...store, appliedVolumeAliases: state.requested }
  })
  throw restartRequired
}

const immichBase = `http://localhost:${uiPort}/api`

/** Make an authenticated request to the Immich API, throwing on non-2xx responses. */
export async function immichApi<T = void>(
  path: string,
  token: string,
  opts?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`${immichBase}${path}`, {
    method: opts?.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': token,
    },
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(
      `Immich API ${opts?.method ?? 'GET'} ${path} failed ${res.status}: ${text}`,
    )
  }
  const ct = res.headers.get('content-type')
  if (ct && ct.includes('application/json')) return res.json() as T
  return undefined as T
}

export class NoAdminError extends Error {
  constructor() {
    super(
      i18n(
        'Immich has no admin account yet. Create one in the Immich web interface first.',
      ),
    )
    this.name = 'NoAdminError'
  }
}

/**
 * Like {@link withTempApiKey}, but gracefully no-ops (returning `undefined`)
 * when no admin exists yet. Use for startup oneshots that need to re-try on
 * every `main` execution until the user completes Immich's sign-up flow.
 *
 * For user-triggered actions where "no admin" should surface as a failure
 * (e.g. resetAdminPassword), call {@link withTempApiKey} directly and let
 * {@link NoAdminError} propagate.
 */
export async function withAdminApiKey<R>(
  pgSub: PgExecSub,
  name: string,
  fn: (ctx: { token: string; adminId: string }) => Promise<R>,
  pgEnv?: Record<string, string>,
): Promise<R | undefined> {
  try {
    return await withTempApiKey(pgSub, name, fn, pgEnv)
  } catch (e) {
    if (e instanceof NoAdminError) return undefined
    throw e
  }
}

/**
 * Creates a temporary Immich API key, runs a callback with the token and admin user ID,
 * then always cleans up the key afterward.
 *
 * Throws {@link NoAdminError} if no admin user exists yet (fresh install, pre-sign-up).
 * Callers that run unconditionally (e.g. startup oneshots) should check {@link hasAdmin}
 * first and skip gracefully.
 *
 * @param pgSub - A subcontainer that can execute psql (running daemon or temp container)
 * @param name - A label for the temp key (e.g. 'startos-smtp')
 * @param fn - Callback receiving { token, adminId }
 * @param pgEnv - Optional environment variables for psql (needed for temp containers)
 */
export async function withTempApiKey<R>(
  pgSub: PgExecSub,
  name: string,
  fn: (ctx: { token: string; adminId: string }) => Promise<R>,
  pgEnv?: Record<string, string>,
): Promise<R> {
  if (!(await hasAdmin(pgSub, pgEnv))) throw new NoAdminError()

  const token = randomBytes(32).toString('base64').replace(/\W/g, '')
  const hashedKeyHex = createHash('sha256').update(token).digest('hex')

  const insertRes = await pgSub.execFail(
    psqlCmd(
      `INSERT INTO api_key (name, key, "userId", permissions) SELECT ${sqlLiteral(name)}, decode(${sqlLiteral(hashedKeyHex)}, 'hex'), id, '{"all"}' FROM "user" WHERE "isAdmin" = true ORDER BY "createdAt" ASC LIMIT 1 RETURNING id, "userId"`,
      true,
    ),
    pgEnv ? { env: pgEnv } : undefined,
  )
  const line = insertRes.stdout.toString().trim().split('\n')[0]
  const [keyId, adminId] = line.split('|')

  try {
    return await fn({ token, adminId })
  } finally {
    await pgSub.execFail(
      psqlCmd(`DELETE FROM api_key WHERE id = ${sqlLiteral(keyId)}`),
      pgEnv ? { env: pgEnv } : undefined,
    )
  }
}

/** A stored key can be revoked from Immich's own UI, so it is checked, not trusted. */
async function apiKeyValid(key: string): Promise<boolean> {
  try {
    const res = await fetch(`${immichBase}/users/me`, {
      headers: { 'x-api-key': key },
    })
    return res.ok
  } catch {
    return false
  }
}

/**
 * Returns the long-lived 'startos-managed' Immich API key, minting one if the
 * stored key is missing or rejected. Undefined until an admin exists to own it.
 */
export async function ensureApiKey(
  effects: T.Effects,
  pgSub: PgExecSub,
  pgEnv?: Record<string, string>,
): Promise<string | undefined> {
  const existing = await storeJson.read((s) => s.apiKey).once()
  if (existing && (await apiKeyValid(existing))) return existing
  if (!(await hasAdmin(pgSub, pgEnv))) return undefined

  const token = randomBytes(32).toString('base64').replace(/\W/g, '')
  const hashedKeyHex = createHash('sha256').update(token).digest('hex')
  // Drop any prior managed key (its raw token is unrecoverable) before minting.
  await pgSub.execFail(
    psqlCmd(`DELETE FROM api_key WHERE name = 'startos-managed'`),
    pgEnv ? { env: pgEnv } : undefined,
  )
  await pgSub.execFail(
    psqlCmd(
      `INSERT INTO api_key (name, key, "userId", permissions) SELECT 'startos-managed', decode(${sqlLiteral(hashedKeyHex)}, 'hex'), id, '{"all"}' FROM "user" WHERE "isAdmin" = true ORDER BY "createdAt" ASC LIMIT 1`,
    ),
    pgEnv ? { env: pgEnv } : undefined,
  )
  await storeJson.merge(effects, { apiKey: token })
  return token
}

/** As {@link ensureApiKey}, but spins its own postgres container when it has to mint. */
export async function getOrMintApiKey(
  effects: T.Effects,
): Promise<string | undefined> {
  const existing = await storeJson.read((s) => s.apiKey).once()
  if (existing && (await apiKeyValid(existing))) return existing
  const pgEnv = await getPostgresEnv(effects)
  return sdk.SubContainer.withTemp(
    effects,
    { imageId: 'postgres' },
    dbMounts,
    'immich-key',
    (pgSub) => ensureApiKey(effects, pgSub, pgEnv),
  )
}

export async function listImmichUsers(
  pgSub: PgExecSub,
  pgEnv?: Record<string, string>,
): Promise<{ id: string; email: string; name: string }[]> {
  const res = await pgSub.execFail(
    psqlCmd(
      `SELECT coalesce(json_agg(json_build_object('id', id, 'email', email, 'name', name) ORDER BY "createdAt"), '[]') FROM "user" WHERE "deletedAt" IS NULL`,
      true,
    ),
    pgEnv ? { env: pgEnv } : undefined,
  )
  return JSON.parse(res.stdout.toString())
}

export async function withDb<R>(
  effects: T.Effects,
  fn: (pgSub: PgExecSub, pgEnv: Record<string, string>) => Promise<R>,
): Promise<R> {
  const pgEnv = await getPostgresEnv(effects)
  return sdk.SubContainer.withTemp(
    effects,
    { imageId: 'postgres' },
    dbMounts,
    'immich-db',
    (pgSub) => fn(pgSub, pgEnv),
  )
}

// The most a service that depends on Immich can be granted.
export const dependentKeyPermissions = {
  'album.read': 'album.read',
  'album.statistics': 'album.statistics',
  'asset.read': 'asset.read',
  'asset.statistics': 'asset.statistics',
  'asset.update': 'asset.update',
  'asset.view': 'asset.view',
  'face.read': 'face.read',
  'memory.read': 'memory.read',
  'person.read': 'person.read',
  'person.statistics': 'person.statistics',
  'tag.read': 'tag.read',
  'user.read': 'user.read',
}

export function accessRequestId(
  key: Pick<DependentKey, 'packageId' | 'keyHash' | 'permissions'>,
): string {
  return createHash('sha256')
    .update(
      JSON.stringify([key.packageId, key.keyHash, [...key.permissions].sort()]),
    )
    .digest('hex')
}

export const accessTaskId = (requestId: string) => `access-request:${requestId}`

export const requesterName = (
  key: Pick<DependentKey, 'packageId' | 'label'>,
) => (key.label ? `${key.packageId} (${key.label})` : key.packageId)

let dependentKeyQueue: Promise<void> = Promise.resolve()

export function withDependentKeyLock<R>(
  operation: () => Promise<R>,
): Promise<R> {
  const result = dependentKeyQueue.then(operation)
  dependentKeyQueue = result.then(
    () => undefined,
    () => undefined,
  )
  return result
}

/** False when the account does not exist or was deleted. */
export async function insertDependentKey(
  pgSub: PgExecSub,
  key: {
    packageId: string
    keyHash: string
    userId: string
    keyId: string
    permissions: string[]
  },
  pgEnv?: Record<string, string>,
): Promise<boolean> {
  const res = await pgSub.execFail(
    psqlCmd(
      `WITH k AS (INSERT INTO api_key (id, name, key, "userId", permissions) SELECT ${sqlLiteral(key.keyId)}, ${sqlLiteral(`StartOS: ${key.packageId}`)}, decode(${sqlLiteral(key.keyHash)}, 'hex'), id, ARRAY[${key.permissions.map(sqlLiteral).join(', ')}]::character varying[] FROM "user" WHERE id::text = ${sqlLiteral(key.userId)} AND "deletedAt" IS NULL RETURNING id) SELECT count(*) FROM k`,
      true,
    ),
    pgEnv ? { env: pgEnv } : undefined,
  )
  return res.stdout.toString().trim() === '1'
}

export async function existingApiKeyIds(
  pgSub: PgExecSub,
  ids: string[],
  pgEnv?: Record<string, string>,
): Promise<string[]> {
  if (!ids.length) return []
  const res = await pgSub.execFail(
    psqlCmd(
      `SELECT id FROM api_key WHERE id::text IN (${ids.map(sqlLiteral).join(', ')})`,
      true,
    ),
    pgEnv ? { env: pgEnv } : undefined,
  )
  return res.stdout.toString().split('\n').filter(Boolean)
}

/** Revokes the matching keys and withdraws the matching requests. */
export async function dropDependentKeys(
  effects: T.Effects,
  pgSub: PgExecSub,
  match: (key: DependentKey) => boolean,
  pgEnv?: Record<string, string>,
): Promise<void> {
  const dropped = (
    (await storeJson.read((s) => s.dependentKeys).once()) ?? []
  ).filter(match)
  if (!dropped.length) return

  const keyIds = dropped.flatMap((k) => (k.keyId ? [k.keyId] : []))
  if (keyIds.length) {
    await pgSub.execFail(
      psqlCmd(
        `DELETE FROM api_key WHERE id::text IN (${keyIds.map(sqlLiteral).join(', ')})`,
      ),
      pgEnv ? { env: pgEnv } : undefined,
    )
  }
  const pending = dropped.filter((k) => !k.keyId)
  if (pending.length) {
    await sdk.action.clearTask(
      effects,
      ...pending.map((k) => accessTaskId(accessRequestId(k))),
    )
  }

  const hashes = new Set(dropped.map((k) => k.keyHash))
  await storeJson.update(
    effects,
    (s) =>
      s && {
        ...s,
        dependentKeys: s.dependentKeys.filter((k) => !hashes.has(k.keyHash)),
      },
  )
}
