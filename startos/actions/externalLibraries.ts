import { T, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  externalFolderPattern,
  FILEBROWSER_MOUNTPOINT,
  getOrMintApiKey,
  immichApi,
  NEXTCLOUD_MOUNTPOINT,
  NEXTEXPLORER_MOUNTPOINT,
  NoAdminError,
  SHARED_VOLUMES_MOUNTPOINT,
  sharedVolumePath,
  sharedVolumeRoots,
  splitSharedVolumePath,
} from '../utils'

const { InputSpec, Value, List, Variants } = sdk

export type ImmichLibrary = {
  id: string
  ownerId: string
  name: string
  importPaths: string[]
}
type ImmichUser = {
  id: string
  email: string
  name?: string
  isAdmin?: boolean
}
type ExposedSources =
  | { nextexplorer?: boolean; filebrowser: boolean; nextcloud: boolean }
  | null
  | undefined

// Granted shared volumes, the id their mount path carries to name.
type Volumes = Record<string, string>
const grantedVolumes = async (effects: T.Effects): Promise<Volumes> =>
  Object.fromEntries(
    sharedVolumeRoots(
      await sdk.getSharedVolumes(effects).once(),
      (await storeJson.read((s) => s.appliedVolumeAliases).once()) ?? {},
    ).map((v) => [v.root, v.name]),
  )

// Custom paths name a shared volume, where Immich's paths carry its id.
// Paths outside a granted volume pass through unchanged.
function swapVolumeSegment(path: string, to: Record<string, string>): string {
  const split = splitSharedVolumePath(path)
  if (!split || !Object.prototype.hasOwnProperty.call(to, split.segment))
    return path
  return `${SHARED_VOLUMES_MOUNTPOINT}/${to[split.segment]}${split.rest}`
}
const pathByName = (path: string, volumes: Volumes) =>
  swapVolumeSegment(path, volumes)
function pathById(path: string, volumes: Volumes): string {
  return swapVolumeSegment(
    path,
    Object.fromEntries(Object.entries(volumes).map(([id, name]) => [name, id])),
  )
}

const asMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))

// The variant set is chosen at render time, so the form infers `source` as
// `{ selection: string; value: any }`. Parsing narrows it back.
const sourceValue = z.discriminatedUnion('selection', [
  z.object({
    selection: z.literal('nextexplorer'),
    value: z.object({ folders: z.array(z.string()) }),
  }),
  z.object({
    selection: z.literal('filebrowser'),
    value: z.object({ folders: z.array(z.string()) }),
  }),
  z.object({
    selection: z.literal('nextcloud'),
    value: z.object({ user: z.string(), folders: z.array(z.string()) }),
  }),
  z.object({
    selection: z.literal('volume'),
    value: z.object({ volume: z.string(), folders: z.array(z.string()) }),
  }),
  z.object({
    selection: z.literal('custom'),
    value: z.object({ paths: z.array(z.string()) }),
  }),
])
type SourceValue = z.infer<typeof sourceValue>

function buildImportPaths(source: SourceValue, volumes: Volumes): string[] {
  if (source.selection === 'volume') {
    const id = source.value.volume
    if (!volumes[id])
      throw new Error(i18n('that shared volume is no longer granted'))
    // No folders means the whole volume.
    const folders = source.value.folders.filter(Boolean)
    return folders.length
      ? folders.map((f) => `${sharedVolumePath(id)}/${f}`)
      : [sharedVolumePath(id)]
  }
  if (source.selection === 'nextexplorer') {
    return source.value.folders
      .filter(Boolean)
      .map((f) => `${NEXTEXPLORER_MOUNTPOINT}/${f}`)
  }
  if (source.selection === 'filebrowser') {
    return source.value.folders
      .filter(Boolean)
      .map((f) => `${FILEBROWSER_MOUNTPOINT}/${f}`)
  }
  if (source.selection === 'nextcloud') {
    const base = `${NEXTCLOUD_MOUNTPOINT}/data/${source.value.user}/files`
    return source.value.folders.filter(Boolean).map((f) => `${base}/${f}`)
  }
  return source.value.paths.filter(Boolean).map((p) => pathById(p, volumes))
}

function parseSource(
  importPaths: string[],
  exposed: ExposedSources,
  volumes: Volumes,
): SourceValue {
  // Wholly one granted volume: either the volume itself or folders inside it.
  for (const id of Object.keys(volumes)) {
    const root = sharedVolumePath(id)
    if (importPaths.length === 1 && importPaths[0] === root)
      return { selection: 'volume', value: { volume: id, folders: [] } }
    if (
      importPaths.length > 0 &&
      importPaths.every(
        (p) => p.startsWith(`${root}/`) && p.length > root.length + 1,
      )
    )
      return {
        selection: 'volume',
        value: {
          volume: id,
          folders: importPaths.map((p) => p.slice(root.length + 1)),
        },
      }
  }

  const nePrefix = `${NEXTEXPLORER_MOUNTPOINT}/`
  const fbPrefix = `${FILEBROWSER_MOUNTPOINT}/`
  const ncRoot = `${NEXTCLOUD_MOUNTPOINT}/data/`

  if (importPaths.length > 0 && exposed?.nextexplorer) {
    if (
      importPaths.every(
        (p) => p.startsWith(nePrefix) && p.length > nePrefix.length,
      )
    ) {
      return {
        selection: 'nextexplorer',
        value: {
          folders: importPaths.map((p) => p.slice(nePrefix.length)),
        },
      }
    }
  }

  if (importPaths.length > 0 && exposed?.filebrowser) {
    if (
      importPaths.every(
        (p) => p.startsWith(fbPrefix) && p.length > fbPrefix.length,
      )
    ) {
      return {
        selection: 'filebrowser',
        value: {
          folders: importPaths.map((p) => p.slice(fbPrefix.length)),
        },
      }
    }
  }

  if (importPaths.length > 0 && exposed?.nextcloud) {
    const parsed = importPaths.map((p) => {
      if (!p.startsWith(ncRoot)) return null
      const m = p.slice(ncRoot.length).match(/^([^/]+)\/files\/(.+)$/)
      return m ? { user: m[1], folder: m[2] } : null
    })
    if (
      parsed.every((x) => x !== null) &&
      parsed.every((x) => x!.user === parsed[0]!.user)
    ) {
      return {
        selection: 'nextcloud',
        value: {
          user: parsed[0]!.user,
          folders: parsed.map((x) => x!.folder),
        },
      }
    }
  }

  return { selection: 'custom', value: { paths: importPaths } }
}

// Anything the source form cannot represent stays custom, verbatim.
function parseLibrary(
  importPaths: string[],
  exposed: ExposedSources,
  volumes: Volumes,
): SourceValue {
  const source = parseSource(importPaths, exposed, volumes)
  if (
    source.selection !== 'custom' &&
    source.value.folders.every((folder) => externalFolderPattern.test(folder))
  )
    return source
  return {
    selection: 'custom',
    value: { paths: importPaths.map((p) => pathByName(p, volumes)) },
  }
}

// `minLength: null` so a freshly-switched variant starts with zero rows —
// an auto-created row inherits the value of the sibling row it replaced.
function foldersBox(
  placeholder = i18n('e.g. Photos'),
  description = i18n(
    'A folder within the source, written relative to its top level, such as Photos or Photos/2024.',
  ),
) {
  return Value.list(
    List.text(
      {
        name: i18n('Folders'),
        default: [],
        minLength: null,
        maxLength: null,
        description,
      },
      {
        patterns: [
          {
            regex: externalFolderPattern.source,
            description: i18n('Must be a valid file path'),
          },
        ],
        placeholder,
      },
    ),
  )
}

const nextexplorerVariant = {
  name: i18n('NextExplorer'),
  spec: InputSpec.of({ folders: foldersBox(i18n('e.g. Files/Photos')) }),
}

const filebrowserVariant = {
  name: i18n('FileBrowser Quantum'),
  spec: InputSpec.of({ folders: foldersBox() }),
}

const nextcloudVariant = {
  name: i18n('Nextcloud'),
  spec: InputSpec.of({
    // The startup-cached list, unioned with users any existing library
    // references, so a library whose user is not cached does not lose it.
    user: Value.dynamicSelect(async ({ effects }) => {
      const apiKey = await getOrMintApiKey(effects)
      const cached =
        (await storeJson.read((s) => s.nextcloudUsers).once()) || []
      const users = new Set<string>(cached)
      if (apiKey) {
        try {
          const libs = await immichApi<ImmichLibrary[]>('/libraries', apiKey)
          const ncRoot = `${NEXTCLOUD_MOUNTPOINT}/data/`
          for (const lib of libs) {
            for (const p of lib.importPaths) {
              if (!p.startsWith(ncRoot)) continue
              const m = p.slice(ncRoot.length).match(/^([^/]+)\/files/)
              if (m) users.add(m[1])
            }
          }
        } catch {}
      }
      const list = [...users].sort()
      const values: Record<string, string> = {}
      for (const u of list) values[u] = u
      return {
        name: i18n('Nextcloud User'),
        values,
        default: list.includes('admin') ? 'admin' : (list[0] ?? null),
        description: i18n('The Nextcloud user account that owns the files.'),
      }
    }),
    folders: foldersBox(),
  }),
}

const volumeVariant = {
  name: i18n('Shared volume'),
  spec: InputSpec.of({
    volume: Value.dynamicSelect(async ({ effects }) => {
      const values = await grantedVolumes(effects)
      return {
        name: i18n('Shared Volume'),
        values,
        default: Object.keys(values)[0] ?? null,
        description: i18n(
          'A shared volume Immich has been given access to in StartOS.',
        ),
      }
    }),
    folders: foldersBox(
      undefined,
      i18n(
        'A folder within the volume, written relative to its top level, such as Photos or Photos/2024. Leave the list empty to use the whole volume.',
      ),
    ),
  }),
}

const customVariant = {
  name: i18n('Custom paths'),
  spec: InputSpec.of({
    paths: Value.list(
      List.text(
        {
          name: i18n('Import Paths'),
          default: [],
          minLength: null,
          maxLength: null,
          description: i18n(
            'Full paths inside Immich. Connected sources are under /mnt/nextexplorer, /mnt/filebrowser and /mnt/nextcloud, and each shared volume is under /mnt/volumes.',
          ),
        },
        {
          patterns: [],
          placeholder: '/mnt/nextcloud/data/<user>/files/Photos',
        },
      ),
    ),
  }),
}

export const inputSpec = InputSpec.of({
  // Display names retain their volume identity until the form is submitted.
  volumeNames: Value.hidden(z.record(z.string(), z.string()).nullish()),
  // The library ids Immich had when this form was rendered. Deletion is scoped
  // to these, so a library created in Immich's own UI (or another session)
  // after the form opened isn't destroyed by a save that never showed it.
  knownIds: Value.hidden(z.array(z.string()).nullish()),
  externalLibraries: Value.list(
    sdk.List.obj(
      { name: i18n('External Libraries') },
      {
        displayAs: '{{name}}',
        spec: InputSpec.of({
          // Null on a newly added row, which is what makes it a create on save.
          id: Value.hidden(z.string().nullish()),
          owner: Value.dynamicSelect(async ({ effects }) => {
            const apiKey = await getOrMintApiKey(effects)
            const values: Record<string, string> = {}
            let adminId: string | null = null
            if (apiKey) {
              try {
                const users = await immichApi<ImmichUser[]>(
                  '/admin/users',
                  apiKey,
                )
                for (const u of users) {
                  values[u.id] = u.name ? `${u.name} (${u.email})` : u.email
                }
                adminId =
                  users.find((u) => u.isAdmin)?.id ?? users[0]?.id ?? null
              } catch {}
            }
            return {
              name: i18n('Immich User'),
              values,
              default: adminId,
              description: i18n(
                'The Immich user who owns this library — their timeline shows the photos. Defaults to the admin and cannot be changed after the library is created.',
              ),
            }
          }),
          name: Value.text({
            name: i18n('Name'),
            description: null,
            placeholder: i18n('My Photos'),
            required: true,
            default: null,
          }),
          // Custom paths is always offered, so every library maps to a variant.
          source: Value.dynamicUnion(async ({ effects }) => {
            const exposed = await storeJson.read((s) => s.exposedSources).once()
            const hasVolumes =
              Object.keys(await grantedVolumes(effects)).length > 0

            const variants: Record<string, { name: string; spec: any }> = {}
            if (exposed?.nextexplorer)
              variants.nextexplorer = nextexplorerVariant
            if (exposed?.filebrowser) variants.filebrowser = filebrowserVariant
            if (exposed?.nextcloud) variants.nextcloud = nextcloudVariant
            if (hasVolumes) variants.volume = volumeVariant
            variants.custom = customVariant

            return {
              name: i18n('Source'),
              default: exposed?.nextexplorer
                ? 'nextexplorer'
                : exposed?.filebrowser
                  ? 'filebrowser'
                  : exposed?.nextcloud
                    ? 'nextcloud'
                    : hasVolumes
                      ? 'volume'
                      : 'custom',
              description: i18n(
                "Where the photos are. A service appears here once it is turned on in Connect Photo Sources, and Shared volume once Immich has been given access to one in StartOS.\n- NextExplorer: folders in NextExplorer\n- FileBrowser Quantum: folders in FileBrowser Quantum\n- Nextcloud: folders in one Nextcloud user's files\n- Shared volume: a StartOS shared volume, or folders in it\n- Custom paths: any other location, as full paths",
              ),
              variants: Variants.of(variants),
              disabled: false,
            }
          }),
        }),
      },
    ),
  ),
})

export const externalLibraries = sdk.Action.withInput(
  'external-libraries',

  async ({ effects }) => ({
    name: i18n('Manage External Libraries'),
    description: i18n(
      'Configure external photo libraries from StartOS shared volumes, NextExplorer, FileBrowser Quantum or Nextcloud',
    ),
    warning: i18n(
      'Removing a library here deletes it from Immich (its photo records — not the source files). The owner is set when the library is created and cannot be changed afterward.',
    ),
    allowedStatuses: 'only-running',
    group: i18n('External Libraries'),
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const apiKey = await getOrMintApiKey(effects)
    const volumes = await grantedVolumes(effects)
    if (!apiKey)
      return { volumeNames: volumes, knownIds: [], externalLibraries: [] }

    const exposed = await storeJson.read((s) => s.exposedSources).once()
    const libs = await immichApi<ImmichLibrary[]>('/libraries', apiKey)
    return {
      volumeNames: volumes,
      knownIds: libs.map((l) => l.id),
      externalLibraries: libs.map((lib) => ({
        id: lib.id,
        owner: lib.ownerId,
        name: lib.name,
        source: parseLibrary(lib.importPaths, exposed, volumes),
      })),
    }
  },

  // Correlate by id: create (no id), update in place (existing id), delete
  // (any rendered library the user removed).
  async ({ effects, input }) => {
    const submitted = input.externalLibraries || []

    const apiKey = await getOrMintApiKey(effects)
    if (!apiKey) throw new NoAdminError()

    const current = await immichApi<ImmichLibrary[]>('/libraries', apiKey)
    const volumes = await grantedVolumes(effects)
    const renderedVolumes = input.volumeNames
    if (
      !renderedVolumes ||
      Object.keys(renderedVolumes).length !== Object.keys(volumes).length ||
      Object.entries(renderedVolumes).some(([id, name]) => volumes[id] !== name)
    )
      throw new Error(
        i18n(
          'Shared volume names or access changed. Reopen Manage External Libraries before saving.',
        ),
      )

    // Immich validates import paths on update, so any row can be rejected.
    const submittedIds = new Set<string>()
    const failures: string[] = []
    for (const row of submitted) {
      // Registered before the attempt: a rejected row is still a submitted one,
      // and must not be swept up by the deletion pass below.
      if (row.id) submittedIds.add(row.id)
      try {
        const source = sourceValue.parse(row.source)
        let importPaths = buildImportPaths(source, volumes)
        const existing = current.find((lib) => lib.id === row.id)
        if (existing && source.selection === 'custom') {
          const displayed = existing.importPaths.map((p) =>
            pathByName(p, volumes),
          )
          if (
            source.value.paths.length === displayed.length &&
            source.value.paths.every((p, index) => p === displayed[index])
          )
            importPaths = existing.importPaths
        }
        if (row.id) {
          // Immich fixes a library's owner at creation, so it isn't sent.
          await immichApi(`/libraries/${row.id}`, apiKey, {
            method: 'PUT',
            body: { name: row.name, importPaths },
          })
          await immichApi(`/libraries/${row.id}/scan`, apiKey, {
            method: 'POST',
          })
        } else {
          const ownerId = row.owner
          if (!ownerId) {
            throw new Error(i18n('select an Immich user to own it'))
          }
          const created = await immichApi<ImmichLibrary>('/libraries', apiKey, {
            method: 'POST',
            body: { ownerId, name: row.name, importPaths },
          })
          await immichApi(`/libraries/${created.id}/scan`, apiKey, {
            method: 'POST',
          })
        }
      } catch (e) {
        failures.push(`${row.name}: ${asMessage(e)}`)
      }
    }

    // Scoped to what the form rendered, so a library created in Immich while it
    // was open is not deleted by a save that never showed it.
    const rendered = new Set(input.knownIds ?? [])
    for (const lib of current) {
      if (submittedIds.has(lib.id) || !rendered.has(lib.id)) continue
      try {
        await immichApi(`/libraries/${lib.id}`, apiKey, { method: 'DELETE' })
      } catch (e) {
        failures.push(`${lib.name}: ${asMessage(e)}`)
      }
    }

    if (failures.length) {
      throw new Error(
        i18n('Saved, except for these libraries:\n${failures}', {
          failures: failures.join('\n'),
        }),
      )
    }

    return null
  },
)
