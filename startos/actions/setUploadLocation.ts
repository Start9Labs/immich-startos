import { sdk } from '../sdk'
import { storeJson, UploadLocation } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  holdsPhotoStorage,
  normalizeUploadSubpath,
  sameLocation,
  uploadMoveOverlaps,
  uploadOverlapMessage,
} from '../utils'

const { InputSpec, Value, Variants } = sdk

const inputSpec = InputSpec.of({
  location: Value.union({
    name: i18n('Photo Storage Location'),
    description: i18n(
      "Where Immich keeps the photos and videos uploaded to it, such as your phone's backups.\n- Immich's own storage: on your server's internal storage, included in Immich's backups.\n- Shared volume: in a folder on a StartOS shared volume, such as an external drive. Not included in Immich's backups; back the volume up on its own.",
    ),
    default: 'local',
    variants: Variants.of({
      local: {
        name: i18n("Immich's own storage"),
        spec: InputSpec.of({}),
      },
      volume: {
        name: i18n('Shared volume'),
        spec: InputSpec.of({
          volume: Value.dynamicSelect(async ({ effects }) => {
            const grants = await sdk.getSharedVolumes(effects).once()
            const current = await storeJson
              .read((s) => s.uploadLocation?.volumeId)
              .once()
            const usable = grants.filter(
              (v) => !v.readonly && holdsPhotoStorage(v),
            )
            return {
              name: i18n('Shared Volume'),
              description: i18n(
                'The shared volume to keep photos and videos on. Only volumes Immich has read/write access to can be chosen; give it access under Shared Volumes in StartOS.',
              ),
              default:
                (usable.find((v) => v.id === current) ?? usable[0])?.id ?? null,
              values: Object.fromEntries(
                grants.map((v) => [
                  v.id,
                  !holdsPhotoStorage(v)
                    ? `${v.name} (${i18n('network share')})`
                    : v.readonly
                      ? `${v.name} (${i18n('read-only')})`
                      : v.name,
                ]),
              ),
              disabled: grants.length
                ? grants.filter((v) => !usable.includes(v)).map((v) => v.id)
                : i18n(
                    'Immich has no access to a shared volume yet. Give it access under Shared Volumes in StartOS, then run this action again.',
                  ),
            }
          }),
          subfolder: Value.text({
            name: i18n('Folder'),
            description: i18n(
              'Folder on the shared volume for Immich to keep photos and videos in. Created automatically. For a move, its library and upload folders must be empty. Other folders are left alone.',
            ),
            default: 'immich',
            required: true,
            placeholder: 'immich',
            patterns: [
              {
                regex: '^(?!/)(?!(?:.*/)?\\.\\.(?:/.*)?$).+$',
                description: i18n(
                  'Cannot start with a slash or contain a .. folder',
                ),
              },
            ],
          }),
          adopt: Value.toggle({
            name: i18n("The Photos Are Already There; Don't Move Anything"),
            description: i18n(
              "Leave this off to have Immich move your photos and videos into the folder. Turn it on only when the folder already holds this Immich's photos and videos, for example after restoring Immich from a backup onto a new server and attaching the drive. Immich uses the folder as it is; this does not verify that every photo is present.",
            ),
            default: false,
          }),
        }),
      },
    }),
  }),
})

export const setUploadLocation = sdk.Action.withInput(
  'set-upload-location',

  async () => ({
    name: i18n('Set Photo Storage Location'),
    description: i18n(
      'Choose where Immich keeps the photos and videos uploaded to it: on its own storage, or on a StartOS shared volume such as an external drive. Immich restarts and moves what it already has to the new place before it comes back.',
    ),
    warning: i18n(
      'Immich is unavailable while your photos and videos are moved, which can take hours for a large library. Do not unplug the drive or shut the server down until the Photo Storage health check says the move is done.',
    ),
    allowedStatuses: 'any',
    group: i18n('Storage'),
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const location = await storeJson.read((s) => s.uploadLocation).once()
    return location
      ? {
          location: {
            selection: 'volume' as const,
            value: {
              volume: location.volumeId,
              subfolder: location.subpath,
              adopt: false,
            },
          },
        }
      : { location: { selection: 'local' as const, value: {} } }
  },

  // main reads uploadLocation reactively, so saving restarts Immich, and the
  // start moves the originals from uploadApplied to it.
  async ({ effects, input }) => {
    const { location } = input
    let uploadLocation: UploadLocation = null
    if (location.selection === 'volume') {
      const grant = (await sdk.getSharedVolumes(effects).once()).find(
        (v) => v.id === location.value.volume,
      )
      if (grant && !holdsPhotoStorage(grant)) {
        throw new Error(
          i18n(
            "Immich cannot keep photos and videos on a network share: StartOS does not let it set the file dates it records for each upload. Choose Immich's own storage or another shared volume.",
          ),
        )
      }
      if (!grant || grant.readonly) {
        throw new Error(
          i18n(
            'Immich needs read/write access to that shared volume. Change its access under Shared Volumes in StartOS, then run this action again.',
          ),
        )
      }
      uploadLocation = {
        volumeId: grant.id,
        subpath: normalizeUploadSubpath(location.value.subfolder),
      }
    }
    const adopt = location.selection === 'volume' && location.value.adopt
    await storeJson.update(effects, (store) => {
      if (!store) return null
      if (store.uploadTransfer) {
        if (!adopt && sameLocation(store.uploadLocation, uploadLocation))
          return store
        throw new Error(
          i18n(
            'A photo storage move is in progress. Let it finish before changing the location or adopting a folder.',
          ),
        )
      }
      if (!adopt && uploadMoveOverlaps(store.uploadApplied, uploadLocation))
        throw new Error(uploadOverlapMessage())
      return {
        ...store,
        uploadLocation,
        ...(adopt
          ? {
              uploadApplied: uploadLocation,
              uploadAdoptionRevision: store.uploadAdoptionRevision + 1,
            }
          : {}),
      }
    })
    return null
  },
)
