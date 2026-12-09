import { T } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  getOrMintApiKey,
  immichApi,
  NoAdminError,
  occupiedSharedVolumes,
  reservedVolumeAliasTargets,
  sharedVolumeRoots,
  splitSharedVolumePath,
  withDb,
} from '../utils'
import { ImmichLibrary } from './externalLibraries'

const { InputSpec, Value } = sdk

// Replacements cannot hide records at their current logical roots.
async function volumeUsage(effects: T.Effects, apiKey: string) {
  const state = await storeJson
    .read((s) => ({
      names: s.sharedVolumeNames,
      aliases: s.appliedVolumeAliases,
      requested: s.volumeAliases,
    }))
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
  const reserved = reservedVolumeAliasTargets(state?.requested ?? {}, aliases)
  const unaliased = granted.filter((v) => !reserved.has(v.id))
  const occupied = new Set(
    await withDb(effects, (pgSub, pgEnv) =>
      occupiedSharedVolumes(
        pgSub,
        unaliased.map((v) => v.root),
        { env: pgEnv },
      ),
    ),
  )
  const free = unaliased.filter((v) => !occupied.has(v.root))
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
        'The granted shared volume that holds the same files, such as the copy restored from a backup. Volumes with external libraries or photos, including trash, or reserved by a reattachment are not offered.',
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
    // Only before-server commits bindings after the API's writers have stopped.
    await storeJson.update(effects, (store) => {
      if (!store) return null
      if (
        reservedVolumeAliasTargets(
          store.volumeAliases,
          store.appliedVolumeAliases,
        ).has(input.replacement)
      )
        throw new Error(invalidSelectionMessage)
      const aliases = { ...store.volumeAliases }
      if (input.missing === input.replacement) delete aliases[input.missing]
      else aliases[input.missing] = input.replacement
      return { ...store, volumeAliases: aliases }
    })
    return null
  },
)
