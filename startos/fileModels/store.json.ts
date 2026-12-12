import { FileHelper, smtpShape, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

const dependentKey = z.looseObject({
  packageId: z.string(),
  keyHash: z.string(),
  permissions: z.array(z.string()),
  label: z.string().nullish(),
  userId: z.string().nullable(),
  keyId: z.string().nullable(),
})
export type DependentKey = z.infer<typeof dependentKey>

// Where the original photos and videos are kept: a folder on a shared volume,
// or null for this package's own `upload` volume.
const uploadLocation = z
  .looseObject({ volumeId: z.string(), subpath: z.string() })
  .nullable()
  .catch(null)
export type UploadLocation = z.infer<typeof uploadLocation>

const uploadTransfer = z
  .looseObject({ id: z.string(), from: uploadLocation, to: uploadLocation })
  .nullable()
  .catch(null)

const shape = z.looseObject({
  postgresPassword: z.string().optional().catch(undefined),
  primaryUrl: z.string().optional().catch(undefined),
  smtp: smtpShape,
  // Sole authority for which dependency volumes main mounts. externalLibraries
  // is superseded and read only by the 3.1.0:1 migration — never a source of truth.
  exposedSources: z
    .looseObject({
      nextexplorer: z.boolean().catch(false),
      filebrowser: z.boolean(),
      nextcloud: z.boolean(),
    })
    .optional()
    .catch(undefined),
  // The 'startos-managed' Immich API key, in plaintext — Immich stores only its hash.
  apiKey: z.string().optional().catch(undefined),
  nextcloudUsers: z.array(z.string()).optional().catch(undefined),
  // Last observed logical-root names survive revocation and backup restore.
  sharedVolumeNames: z.record(z.string(), z.string()).catch({}),
  // Where the user wants the originals (Set Photo Storage Location), and where
  // they are now. They differ from the moment the action is saved until the
  // move that the next start performs has finished.
  uploadLocation,
  uploadApplied: uploadLocation,
  // An active transfer owns its destination until its applied state is durable.
  uploadTransfer,
  uploadAdoptionRevision: z.number().int().nonnegative().catch(0),
  // Requested logical-root bindings; grants never override an applied binding.
  volumeAliases: z.record(z.string(), z.string()).catch({}),
  // Only before-server advances this map after checking every vacated root.
  appliedVolumeAliases: z.record(z.string(), z.string()).catch({}),
  // Set by a restore, whose backup holds no thumbnails or transcodes; cleared
  // once Immich has queued their regeneration.
  regenerateDerivedFiles: z.boolean().catch(false),
  // A null keyId is a request the user has not yet approved.
  dependentKeys: z.array(dependentKey).catch([]),
  // Superseded by `exposedSources`; read only by 3.1.0:1's migration.
  externalLibraries: z
    .array(
      z.looseObject({
        name: z.string(),
        source: z.discriminatedUnion('selection', [
          z.looseObject({
            selection: z.literal('nextcloud'),
            value: z.looseObject({
              user: z.string(),
              path: z.string(),
            }),
          }),
          z.looseObject({
            selection: z.literal('filebrowser'),
            value: z.looseObject({
              path: z.string(),
            }),
          }),
        ]),
      }),
    )
    .optional()
    .catch(undefined),
})

export const storeJson = FileHelper.json(
  { base: sdk.volumes.startos, subpath: './store.json' },
  shape,
)
