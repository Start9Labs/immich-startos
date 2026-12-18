# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

**Start every task at the recipe index** — `../start-technologies/projects/start-sdk/docs/src/recipes.md`
(or <https://docs.start9.com/packaging/recipes.html>). It maps an intent ("prompt the user to create
admin credentials", "expose a web UI") to the constructs, the reference pages, and a named production
package to copy. Find the recipe before you read this package's neighbours: a package you reach by
grepping may be non-conformant, and the recipe outranks it.

Freshly scaffolded? Work the
[New Package Checklist](../start-technologies/projects/start-sdk/docs/src/new-package-checklist.md)
(or <https://docs.start9.com/packaging/new-package-checklist.html>) from top to bottom. It is a
guide page, not a file in this repo — read it, don't copy it in.

Keep `README.md` (technical reference for an AI support or administering agent) and
`instructions.md` (end-user docs) in sync with your changes. This file restates neither:
whoever changes the package has both, so it carries only what they don't — repo mechanics,
a change that looks right and is not, where the next thing gets added, a naming trap, a
build or test invocation particular to this repo.

**Fix a defect you spot rather than reporting it** — you have the package open and the
context to be sure. File **a GitHub issue on this repo** only when the call isn't yours to
make: you can't pin the cause down, two defensible fixes exist, or it's too large to ride on
the work in hand. An open issue is a report, not a queue — implement one when you're asked
to or when it's labelled `Approved`, then close it with `Closes #<n>`.

Don't record work in the repo instead: no `TODO.md`, no `NOTES.md`, no `PLAN.md`. What you
verified, tried, and decided belongs in the commit message and the PR body.

## This repo

- **`cache-nextcloud-users` must stay ordered after `ensure-api-key`.** Both merge into `store.json`, and concurrent merges drop each other's keys.
- **Keep the AMD GPU match a positive allowlist of discrete families.** StartOS's regex engine has no lookahead, so an iGPU exclusion cannot be expressed, and plain `Radeon` would put `rocm` on Ryzen APU graphics.
- **The `Makefile`'s `TARGETS`/`ARCHES` overrides and `<variant>-<arch>` leaf rules must stay above the `include` line**, or the release matrix builds nothing.
- **A write added to `dependentKeyPermissions` must be named in plain words wherever it is approved:** the task reason in `requestAccess.ts`, and the label and warning in `approveAccess.ts`, as `asset.update` is. A service that raises the task itself writes its own reason, so the form must say it without the reason's help. Any service that depends on Immich can request the list.
- **Mount each granted volume at `sharedVolumePath(root)` from `sharedVolumeRoots` and `appliedVolumeAliases`, never at its name, a bare `id` or pending `volumeAliases`.** Regranting an original never overrides its applied replacement. `before-server` validates vacated roots with the API stopped; changing the applied map must restart main before the API starts.
- **Mask `ORIGINALS_FOLDERS`, never their parent: sibling library files remain visible.** Transfer views exist only in pending contexts, which cannot start the API. Final cleanup invalidates main after the transfer journal is cleared.
- **Never start the server while `uploadApplied` differs from `uploadLocation` or `uploadTransfer` remains active.** Immich reads an empty folder as every photo missing. `moveOriginals` runs in `before-server` for that reason, and `main` returns only the failing `upload-location` check when a needed volume is unusable.
- **Never create a photo storage transfer to a `network` volume; `holdsPhotoStorage` is the one check.** An existing transfer may resume until its journal is cleared. Immich sets each upload's mtime, which StartOS CIFS mounts refuse.
- **A new folder of originals goes into `ORIGINALS_FOLDERS`**, which drives the mounts and the move alike. Immich's `StorageFolder` enum is the list to check on an upstream bump.
- **Complete Immich's sign-up before testing anything that needs an admin.** Until the first account exists (web sign-up, or `POST /api/auth/admin-sign-up`), `ensure-api-key` no-ops and both library actions fail.
- **`request-access`'s `label` is display-only.** The service chooses it, so never use it for the key's name, the request id or ownership: only `caller` identifies the service.
- **`approve-access`'s `account` only proposes.** A service's task fills it, so it may select an account in the form the user submits and never grants one.
