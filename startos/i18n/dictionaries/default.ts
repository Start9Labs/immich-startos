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
  'Available under /mnt/volumes: ${names}': 103,
} as const

/**
 * Plumbing. DO NOT EDIT.
 */
export type I18nKey = keyof typeof dict
export type LangDict = Record<(typeof dict)[I18nKey], string>
export default dict
