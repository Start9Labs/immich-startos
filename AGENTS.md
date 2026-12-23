# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## This repo

- **`cache-nextcloud-users` must stay ordered after `ensure-api-key`.** Both merge into `store.json`, and concurrent merges drop each other's keys.
- **The `Makefile`'s `TARGETS`/`ARCHES` overrides and `<variant>-<arch>` leaf rules must stay above the `include` line**, or the release matrix builds nothing.
- **A write added to `dependentKeyPermissions` must be named in plain words wherever it is approved:** the task reason in `requestAccess.ts`, and the label and warning in `approveAccess.ts`, as `asset.update` is. A service that raises the task itself writes its own reason, so the form must say it without the reason's help. Any service that depends on Immich can request the list.
- **Mount each granted volume at `sharedVolumePath(root)` from `sharedVolumeRoots` and `appliedVolumeAliases`, never at its name, a bare `id` or pending `volumeAliases`.** Regranting an original never overrides its applied replacement. `before-server` validates vacated roots with the API stopped; changing the applied map must restart main before the API starts.
- **Mask `ORIGINALS_FOLDERS`, never their parent: sibling library files remain visible.** Transfer views exist only in pending contexts, which cannot start the API. Final cleanup invalidates main after the transfer journal is cleared.
- **Never start the server while `uploadApplied` differs from `uploadLocation` or `uploadTransfer` remains active.** Immich reads an empty folder as every photo missing. `moveOriginals` runs in `before-server` for that reason, and `main` returns only the failing `upload-location` check when a needed volume is unusable.
- **Never create a photo storage transfer to a `network` volume; `holdsPhotoStorage` is the one check.** An existing transfer may resume until its journal is cleared. Immich sets each upload's mtime, which StartOS CIFS mounts refuse.
- **A new folder of originals goes into `ORIGINALS_FOLDERS`**, which drives the mounts and the move alike. Immich's `StorageFolder` enum is the list to check on an upstream bump.
- **Complete Immich's sign-up before testing anything that needs an admin.** Until the first account exists (web sign-up, or `POST /api/auth/admin-sign-up`), `ensure-api-key` no-ops and both library actions fail.
