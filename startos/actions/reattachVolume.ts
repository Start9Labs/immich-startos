import { T } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  getOrMintApiKey,
  immichApi,
  NoAdminError,
  occupiedSharedVolumes,
  sharedVolumeRoots,
  splitSharedVolumePath,
  withDb,
} from '../utils'
import { ImmichLibrary } from './externalLibraries'

const { InputSpec, Value } = sdk

// Missing: volume ids Immich's libraries use that no granted volume is mounted
// at, with the libraries' names. Free: granted volumes with no records of
// their own that are not reattached in place of another.
async function volumeUsage(effects: T.Effects, apiKey: string) {
  const state = await storeJson
    .read((s) => ({ names: s.sharedVolumeNames, aliases: s.volumeAliases }))
    .once()
  const aliases = state?.aliases ?? {}
  const granted = sharedVolumeRoots(
    await sdk.getSharedVolumes(effects).once(),
    aliases,
  )
  const libs = await immichApi<ImmichLibrary[]>('/libraries', apiKey)
  const missing: Record<string, string[]> = {}
  for (const lib of libs) {
    for (const p of lib.importPaths) {
      const id = splitSharedVolumePath(p)?.segment
      if (!id || granted.some((v) => v.root === id)) continue
      missing[id] = [...new Set([...(missing[id] ?? []), lib.name])]
    }
  }
  const unaliased = granted.filter(
    (v) => v.root === v.id && !Object.values(aliases).includes(v.id),
  )
  const occupied = new Set(
    await withDb(effects, (pgSub, pgEnv) =>
      occupiedSharedVolumes(
        pgSub,
        unaliased.map((v) => v.id),
        pgEnv,
      ),
    ),
  )
  const free = unaliased.filter((v) => !occupied.has(v.id))
  const names: Record<string, string> = state?.names ?? {}
  return { missing, free, names }
}

const inputSpec = InputSpec.of({
  missing: Value.dynamicSelect(async ({ effects }) => {
    const apiKey = await getOrMintApiKey(effects)
    const { missing, names } = apiKey
      ? await volumeUsage(effects, apiKey)
      : {
          missing: {} as Record<string, string[]>,
          names: {} as Record<string, string>,
        }
    const values = Object.fromEntries(
      Object.entries(missing).map(([id, libraries]) => {
        const usage = i18n('Used by ${libraries}', {
          libraries: libraries.join(', '),
        })
        return [id, names[id] ? `${names[id]} — ${usage}` : usage]
      }),
    )
    return {
      name: i18n('Missing Volume'),
      description: i18n(
        'The shared volume the libraries were created on, shown by its last known name and the libraries that use it.',
      ),
      values,
      default: Object.keys(values)[0] ?? null,
      disabled: Object.keys(values).length
        ? false
        : i18n(
            'No external library uses a shared volume that Immich no longer has.',
          ),
    }
  }),
  replacement: Value.dynamicSelect(async ({ effects }) => {
    const apiKey = await getOrMintApiKey(effects)
    const { free } = apiKey ? await volumeUsage(effects, apiKey) : { free: [] }
    const values = Object.fromEntries(free.map((v) => [v.id, v.name]))
    return {
      name: i18n('Replacement'),
      description: i18n(
        'The granted shared volume that holds the same files, such as the copy restored from a backup. Volumes Immich already has photos or libraries on, including trashed photos, or that already replace another volume, are not offered.',
      ),
      values,
      default: free[0]?.id ?? null,
      disabled: free.length
        ? false
        : i18n(
            'No granted shared volume is unused. Give Immich access to a fresh restored copy without indexing it first.',
          ),
    }
  }),
})

export const reattachVolume = sdk.Action.withInput(
  'reattach-shared-volume',

  async () => ({
    name: i18n('Reattach Shared Volume'),
    description: i18n(
      'Point the external libraries on a shared volume Immich no longer has at the volume that replaces it, such as its copy restored from a backup, keeping their albums, people and favorites. Immich restarts to apply it.',
    ),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('External Libraries'),
    visibility: 'enabled',
  }),

  inputSpec,

  async () => null,

  async ({ effects, input }) => {
    const invalidSelectionMessage = i18n(
      'Choose a missing volume and an unused, unreserved replacement.',
    )
    const apiKey = await getOrMintApiKey(effects)
    if (!apiKey) throw new NoAdminError()
    const { missing, free } = await volumeUsage(effects, apiKey)
    if (
      !missing[input.missing] ||
      !free.some((v) => v.id === input.replacement)
    )
      throw new Error(invalidSelectionMessage)
    // Main restarts on the change and mounts the replacement at the missing
    // volume's path.
    await storeJson.update(effects, (store) => {
      if (!store) return null
      if (
        Object.entries(store.volumeAliases).some(
          ([from, to]) => to === input.replacement && from !== input.missing,
        )
      )
        throw new Error(invalidSelectionMessage)
      return {
        ...store,
        volumeAliases: {
          ...store.volumeAliases,
          [input.missing]: input.replacement,
        },
      }
    })
    return null
  },
)
