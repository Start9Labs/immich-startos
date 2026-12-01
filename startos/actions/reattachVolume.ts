import { T } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  getOrMintApiKey,
  immichApi,
  NoAdminError,
  splitSharedVolumePath,
} from '../utils'
import { ImmichLibrary } from './externalLibraries'

const { InputSpec, Value } = sdk

// Missing: volume ids Immich's libraries use but no longer has, with the
// libraries' names. Free: granted volumes no library uses yet.
async function volumeUsage(effects: T.Effects, apiKey: string) {
  const granted = await sdk.getSharedVolumes(effects).once()
  const libs = await immichApi<ImmichLibrary[]>('/libraries', apiKey)
  const missing: Record<string, string[]> = {}
  const used = new Set<string>()
  for (const lib of libs) {
    for (const p of lib.importPaths) {
      const id = splitSharedVolumePath(p)?.segment
      if (!id) continue
      used.add(id)
      if (granted.some((v) => v.id === id)) continue
      missing[id] = [...new Set([...(missing[id] ?? []), lib.name])]
    }
  }
  const free = granted.filter((v) => !used.has(v.id))
  return { missing, free }
}

const inputSpec = InputSpec.of({
  missing: Value.dynamicSelect(async ({ effects }) => {
    const apiKey = await getOrMintApiKey(effects)
    const { missing } = apiKey
      ? await volumeUsage(effects, apiKey)
      : { missing: {} as Record<string, string[]> }
    const values = Object.fromEntries(
      Object.entries(missing).map(([id, names]) => [
        id,
        i18n('Used by ${libraries}', { libraries: names.join(', ') }),
      ]),
    )
    return {
      name: i18n('Missing Volume'),
      description: i18n(
        'The shared volume the libraries were created on, shown by the libraries that use it.',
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
        'The granted shared volume that holds the same files, such as the copy restored from a backup. Volumes an external library already uses are not offered.',
      ),
      values,
      default: free[0]?.id ?? null,
      disabled: free.length
        ? false
        : i18n(
            'No granted shared volume is free to take its place. Give Immich access to the restored volume in StartOS, without adding a library on it.',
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
    const apiKey = await getOrMintApiKey(effects)
    if (!apiKey) throw new NoAdminError()
    const { missing, free } = await volumeUsage(effects, apiKey)
    if (
      !missing[input.missing] ||
      !free.some((v) => v.id === input.replacement)
    )
      throw new Error(
        i18n(
          'Choose a volume Immich no longer has, and a granted volume no external library uses yet.',
        ),
      )
    await storeJson.update(effects, (store) =>
      store
        ? {
            ...store,
            volumeReattachments: [
              ...store.volumeReattachments.filter(
                (r) => r.from !== input.missing,
              ),
              { from: input.missing, to: input.replacement },
            ],
          }
        : null,
    )
    await sdk.restart(effects)
    return null
  },
)
