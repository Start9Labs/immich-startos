export const DEFAULT_LANG = 'en_US'

const dict = {
  // main.ts
  'Starting Immich': 0,
  'Web Interface': 1,
  'The web interface is ready': 2,
  'The web interface is not ready': 3,

  // interfaces.ts
  'Web UI': 6,
  'The Immich web interface for managing your photo library': 7,

  // actions/externalLibraries.ts
  'A folder within the source, written relative to its top level, such as Photos or Photos/2024.': 9,
  'Must be a valid file path': 10,
  'External Libraries': 11,
  Name: 12,
  Source: 14,
  Nextcloud: 16,
  'Nextcloud User': 17,
  'The Nextcloud user account that owns the files.': 18,
  'FileBrowser Quantum': 20,
  'Configure external photo libraries from StartOS shared volumes, NextExplorer, FileBrowser Quantum or Nextcloud': 21,
  'Manage External Libraries': 25,
  'Immich User': 41,
  'The Immich user who owns this library — their timeline shows the photos. Defaults to the admin and cannot be changed after the library is created.': 42,
  'Removing a library here deletes it from Immich (its photo records — not the source files). The owner is set when the library is created and cannot be changed afterward.': 43,
  Folders: 44,
  'Custom paths': 45,
  'Import Paths': 46,
  "Where the photos are. A service appears here once it is turned on in Connect Photo Sources, and Shared volume once Immich has been given access to one in StartOS.\n- NextExplorer: folders in NextExplorer\n- FileBrowser Quantum: folders in FileBrowser Quantum\n- Nextcloud: folders in one Nextcloud user's files\n- Shared volume: a StartOS shared volume, or folders in it\n- Custom paths: any other location, as full paths": 47,
  NextExplorer: 48,
  'Full paths inside Immich. Connected sources are under /mnt/nextexplorer, /mnt/filebrowser and /mnt/nextcloud, and each shared volume is under /mnt/volumes.': 50,
  'e.g. Photos': 90,
  'e.g. Files/Photos': 91,
  'My Photos': 92,
  'select an Immich user to own it': 93,
  'Saved, except for these libraries:\n${failures}': 94,

  // actions/resetAdminPassword.ts
  'Reset Admin Password': 26,
  'Reset the admin password to a new randomly generated password': 27,
  'Password Reset': 28,
  'The admin password has been reset': 29,
  'New Password': 30,
  'Replaces the Immich admin password with a new random one. The current password stops working, and the new one is shown only once.': 51,

  // actions/configureSmtp.ts
  'Configure SMTP': 22,
  'Use system or custom SMTP credentials for Immich email notifications': 23,

  // actions/connectSources.ts
  'Connect Photo Sources': 35,
  'Choose which other StartOS services Immich may read photos and videos from. Turning a source on mounts its files into Immich (read-only) so you can add them as an external library — here or in the Immich admin UI. Immich restarts automatically to apply the change.': 36,
  'Allow Immich to read photos and videos stored in NextExplorer.': 49,
  'Allow Immich to read photos and videos stored in FileBrowser Quantum.': 37,
  'Allow Immich to read photos and videos stored in Nextcloud.': 38,

  // actions/requestAccess.ts
  'Request Access': 52,
  'Ask for access to one Immich account with an API key the requesting service generated': 53,
  'Key Hash': 54,
  'SHA-256 of the API key, in lowercase hex': 55,
  'Must be 64 lowercase hex characters': 56,
  Permissions: 57,
  'At most 64 characters, without angle brackets or control characters': 83,
  'Only a service can request access': 58,
  'Choose at least one permission': 59,
  'This key was already requested': 60,
  'Withdraw the pending request before changing who raises its approval task': 151,
  '${packageId} is asking to read an Immich account': 61,
  '${packageId} is asking to read and change photos in an Immich account': 78,

  // actions/approveAccess.ts
  'Approve Access': 62,
  "Let a service access one Immich account's library with the permissions it asked for, or deny its request": 63,
  Request: 64,
  'The service asking, and what it would be allowed to do': 65,
  Decision: 66,
  'If the chosen account already has a key from this service, approving replaces it': 84,
  'has a key from ${services}': 85,
  'Access Approved': 86,
  'This replaced the key ${packageId} already had in this account.': 87,
  Approve: 67,
  'Immich Account': 68,
  'The account whose library the service can access': 69,
  Deny: 70,
  'That request is no longer pending': 71,
  'Only the user can approve access': 77,
  'No Immich account has the ID ${userId}, or it was deleted': 72,
  'can change photos': 79,
  'A request marked “${flag}” lets that service change the dates, locations, descriptions, ratings, favourites and other details of any photo or video in the chosen account, and archive or hide them, many at once. Immich cannot undo these changes.': 80,

  // actions/revokeAccess.ts
  'Revoke Access': 73,
  "Delete the requesting service's API key, or withdraw its pending request": 74,
  'Only a service can revoke its access': 76,

  // primaryUrl.ts
  URL: 31,
  'Set Primary URL': 32,
  'Choose which of your Immich URLs should be advertised as the external domain. Immich uses this URL when generating public share links for albums and assets. Immich restarts automatically to apply the change.': 33,

  // init/primaryUrlTask.ts
  'Primary URL removed. Select a new primary URL.': 34,

  // utils.ts
  'Immich has no admin account yet. Create one in the Immich web interface first.': 95,
  'Shared volume': 96,
  'Shared Volume': 97,
  'A shared volume Immich has been given access to in StartOS.': 98,
  'A folder within the volume, written relative to its top level, such as Photos or Photos/2024. Leave the list empty to use the whole volume.': 99,
  'that shared volume is no longer granted': 100,
  'Shared Volumes': 101,
  'Not available: ${names}': 102,
  'Available: ${names}': 103,
  'Photo Storage Location': 104,
  "Immich's own storage": 105,
  'The shared volume to keep photos and videos on. Only volumes Immich has read/write access to can be chosen; give it access under Shared Volumes in StartOS.': 106,
  'read-only': 107,
  'Immich has no access to a shared volume yet. Give it access under Shared Volumes in StartOS, then run this action again.': 108,
  Folder: 109,
  'Folder on the shared volume for Immich to keep photos and videos in. Created automatically. For a move, its library and upload folders must be empty. Other folders are left alone.': 110,
  'Cannot start with a slash or contain a .. folder': 111,
  "The Photos Are Already There; Don't Move Anything": 112,
  'Set Photo Storage Location': 113,
  'Choose where Immich keeps the photos and videos uploaded to it: on its own storage, or on a StartOS shared volume such as an external drive. Immich restarts and moves what it already has to the new place before it comes back.': 114,
  'Immich is unavailable while your photos and videos are moved, which can take hours for a large library. Do not unplug the drive or shut the server down until the Photo Storage health check says the move is done.': 115,
  Storage: 116,
  'Immich needs read/write access to that shared volume. Change its access under Shared Volumes in StartOS, then run this action again.': 117,
  'Immich no longer has access to the shared volume that holds your photos and videos, so it is not running. Give it access again in StartOS.': 118,
  'Immich has read-only access to ${name}, which holds your photos and videos, so it is not running. Change the access to read/write in StartOS.': 119,
  '${name}, which holds your photos and videos, is not available, so Immich is not running. It starts once the volume is available again.': 120,
  'Photo Storage': 121,
  'Photos and videos are stored on ${name}': 122,
  'Moving your photos and videos to ${name}. Immich starts when this is done; a large library can take hours.': 123,
  'The folder chosen on ${name} already has photos in it, so nothing was moved. Run Set Photo Storage Location and choose an empty folder.': 124,
  '${name} has ${avail} GiB free and your photos and videos need ${need} GiB, so nothing was moved. Free up space, or run Set Photo Storage Location to choose another place.': 125,
  'Moving your photos and videos to ${name} was interrupted. Immich will resume the recorded move before starting. The service log has the details.': 126,
  "Where Immich keeps the photos and videos uploaded to it, such as your phone's backups.\n- Immich's own storage: on your server's internal storage, included in Immich's backups.\n- Shared volume: in a folder on a StartOS shared volume, such as an external drive. Not included in Immich's backups; back the volume up on its own.": 127,
  "Leave this off to have Immich move your photos and videos into the folder. Turn it on only when the folder already holds this Immich's photos and videos, for example after restoring Immich from a backup onto a new server and attaching the drive. Immich uses the folder as it is; this does not verify that every photo is present.": 128,
  'A photo storage move is in progress. Let it finish before changing the location or adopting a folder.': 129,
  'Used by ${libraries}': 130,
  'Missing Volume': 131,
  'The shared volume the libraries were created on, shown by its last known name and the libraries that use it.': 132,
  'No external library uses a shared volume that Immich no longer has.': 133,
  Replacement: 134,
  'The granted shared volume that holds the same files, such as the copy restored from a backup. Volumes with external libraries or photos, including trash, or reserved by a reattachment are not offered.': 135,
  'No granted shared volume is unused. Give Immich access to a fresh restored copy without indexing it first.': 136,
  'Reattach Shared Volume': 137,
  'Point the external libraries on a shared volume Immich no longer has at the volume that replaces it, such as its copy restored from a backup, keeping their albums, people and favorites. Immich restarts to apply it.': 138,
  'Choose a missing volume and an unused, unreserved replacement.': 139,
  'Shared volume names or access changed. Reopen Manage External Libraries before saving.': 140,
  'Applying shared volume reattachment': 144,
  'Reattachment was not applied. Indexed paths still use ${names}. Choose another replacement.': 145,
  'Shared volume reattachment could not be applied. Restart Immich to retry or choose another replacement. See the service log for details.': 146,
  'The source and destination originals overlap. Choose a different photo storage folder.': 147,
  'network share': 148,
  "Immich cannot keep photos and videos on a network share: StartOS does not let it set the file dates it records for each upload. Choose Immich's own storage or another shared volume.": 149,
  '${name}, chosen for your photos and videos, is a network share, so Immich is not running. Immich cannot keep uploads on a network share. Run Set Photo Storage Location and choose another place.': 150,
} as const

/**
 * Plumbing. DO NOT EDIT.
 */
export type I18nKey = keyof typeof dict
export type LangDict = Record<(typeof dict)[I18nKey], string>
export default dict
