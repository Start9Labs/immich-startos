<p align="center">
  <img src="icon.svg" alt="Immich Logo" width="21%">
</p>

# Immich on StartOS

> Everything not listed in this document should behave the same as upstream
> Immich. If a feature, setting, or behavior is not mentioned here, the
> upstream documentation is accurate and fully applicable — see the
> Documentation section of `instructions.md` for links.

[Immich](https://github.com/immich-app/immich) is a self-hosted photo and video library with machine-learning search, face recognition, and mobile apps. This package runs the whole four-container stack, ships one build per accelerator, and can read a StartOS shared volume, or another StartOS service's files, as an external library without copying them.

- **Upstream repo:** <https://github.com/immich-app/immich>
- **Wrapper repo:** <https://github.com/Start9Labs/immich-startos>

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

Four upstream images, unmodified — and **StartOS picks the accelerator build for you**, the most hardware-specific variant compatible with the machine.

| Variant    | Machine-learning image | Architectures   | Declared for                              |
| ---------- | ---------------------- | --------------- | ----------------------------------------- |
| `generic`  | CPU build              | x86_64, aarch64 | Everything else — the sole fallback       |
| `cuda`     | CUDA build             | x86_64          | Any NVIDIA GPU                            |
| `rocm`     | ROCm build             | x86_64          | A discrete AMD GPU on the `amdgpu` driver |
| `openvino` | OpenVINO build         | x86_64          | An Intel GPU on the `i915` driver         |

**Only the machine-learning image differs between variants.** The server image is the same in all four; what changes with the variant is whether `nvidiaContainer` is declared on it and which hardware requirement gates the install. The other two images — PostgreSQL and Valkey — never vary.

| Subcontainer    | Purpose                                                  |
| --------------- | -------------------------------------------------------- |
| `immich-server` | The application and API — the one to `attach` to         |
| `immich-ml`     | Machine learning: search embeddings and face recognition |
| `postgres`      | Immich's database, on a vector-extension build           |
| `valkey`        | The job queue and cache                                  |

The server and ML containers both run with `runAsInit`, since each image supervises its own processes. The ML container runs with `MACHINE_LEARNING_MODEL_REVISION=v2`, Immich's optimized re-export of the same models. The server waits on postgres and valkey; nothing else is ordered.

The server's `/etc/hosts` resolves Immich's default `immich-machine-learning` hostname to loopback. The package does not overwrite the administrator's configured ML URLs.

**Integrated AMD GPUs are excluded on purpose.** The `rocm` requirement matches discrete families by product name — Navi, Radeon RX, Radeon VII, Instinct — because ROCm is unreliable on integrated Radeon; those machines fall back to `generic` and run inference on CPU. The match is a positive allowlist rather than an iGPU exclusion because StartOS's regex engine has no lookahead.

## Volume and Data Layout

Four volumes, and the split matters for what a backup costs.

| Volume        | Mount Point                      | Purpose                                                  |
| ------------- | -------------------------------- | -------------------------------------------------------- |
| `upload`      | `/usr/src/app/upload` (server)   | Every photo and video you have uploaded, plus thumbnails |
| `db`          | `/var/lib/postgresql` (postgres) | The database — albums, faces, metadata, search index     |
| `model-cache` | `/cache` (immich-ml)             | Downloaded ML models                                     |
| `startos`     | — (host side)                    | `store.json`; never mounted into a container             |

An external library's source volume is additionally mounted into the **server** container, **read-only** — NextExplorer's at `/mnt/nextexplorer`, FileBrowser Quantum's at `/mnt/filebrowser`, Nextcloud's user files (its `data` directory, not its configuration or apps) at `/mnt/nextcloud/data`. Immich indexes those files in place; it never copies them onto the `upload` volume, and it cannot modify them.

**Every shared volume granted to Immich is mounted into the server container at `/mnt/volumes/<logical root>`**, read-only or writable as the grant says. Ordinarily the root is its volume id; a replacement keeps the missing volume's root. A regranted original uses an `original-`-prefixed root instead of displacing its replacement. Nothing has to be switched on in an action: the grant is the switch, and granting, changing, renaming or revoking one restarts the service. A volume that is offline at start is skipped, and the service runs without it.

**The mount path carries a stable logical root, not the volume's name.** Immich records absolute paths for every photo, sidecar, import path and exclusion pattern, so a name in the path would change all of them on a rename. Renaming a volume changes nothing Immich recorded. The actions show and accept volumes by name and translate; Immich's own library page and photo details show the logical root.

**A writable grant changes what Immich can do to the files.** It saves a photo's edited date, location, description and rating in an `.xmp` file beside the photo, so those edits last. It also **deletes the file from the volume when the photo is permanently deleted in Immich**. A read-only grant allows neither.

### Keeping uploads on a shared volume

By default everything Immich stores is on the `upload` volume. **Set Photo Storage Location** moves the originals — the photos and videos uploaded to Immich, which are the bulk of it — into a folder on a shared volume, typically an external drive.

**Only the two folders of originals move.** Immich's media folder has six, and the shared volume's `<folder>/library` and `<folder>/upload` are mounted over the two that hold originals:

| Folder under `/usr/src/app/upload` | Holds                                        | With a shared volume chosen  |
| ---------------------------------- | -------------------------------------------- | ---------------------------- |
| `upload`                           | Originals as uploaded                        | On the shared volume         |
| `library`                          | Originals filed by Immich's storage template | On the shared volume         |
| `thumbs`                           | Thumbnails and previews                      | Stays on the `upload` volume |
| `encoded-video`                    | Transcoded videos                            | Stays on the `upload` volume |
| `profile`                          | Profile pictures                             | Stays on the `upload` volume |
| `backups`                          | Immich's own database dumps, if turned on    | Stays on the `upload` volume |

Thumbnails stay on internal storage so browsing does not wait on a slow drive. Because the folders are mounted at the paths Immich already uses, **nothing Immich recorded changes**: its database keeps the same paths wherever the files are.

**Only the uploaded-original folders are masked in the whole-volume view.** An empty read-only folder of the `upload` volume (`.startos-empty`) is mounted over `/mnt/volumes/<logical root>/<folder>/{library,upload}`. The parent and other files remain visible, including when `<folder>` is `.`. An external library cannot index uploaded originals through that view and then delete them through duplicate assets.

**Transfer views never coexist with the API.** Pending copy or marker cleanup mounts storage roots under `/mnt/startos-photo-storage`; local-to-shared moves also use `/mnt/startos-upload`. Once applied state matches the request and the journal is cleared, a derived `uploadSettled` observation restarts main. The next context has only the destination's public masks and no transfer views. The pending context cannot start the API, even if its oneshot retries before main restarts.

**Switching moves the data, at the next start.** `store.json` holds where the originals should be (`uploadLocation`) and where they are (`uploadApplied`). When they differ, the `before-server` oneshot — the server is not yet running — copies both folders to the new place, checks that every file arrived with its size, empties the old place, and records the new one. It works in every direction: internal to a volume, back again, and from one volume or folder to another.

- **The source is emptied only after the whole copy is verified.** A persistent transfer id binds the source and destination to `.startos-moving`, whose token is published atomically. The marker remains through source cleanup, the applied-location write and its durability sync, and is then removed before the transfer record is cleared. Interrupted cleanup resumes the same transfer; a completed transfer is not replayed after a dependency restart.
- **The destination folders must be empty.** A destination that already has files in `library` or `upload` fails before copying unless its marker contains this transfer's id. Another transfer's marker never permits overwriting its files.
- **Same-volume originals subtrees must not overlap.** The action and relocation owner reject intersections before a transfer journal is created. Moving `immich` to `immich/library/new` is unsafe; moving `immich/old` to `immich` is allowed when the destination originals folders are empty.
- **Free space is checked first** when the two places are on different filesystems. A matching in-progress transfer skips the full-copy preflight; already-copied bytes do not count as newly required space.
- **File modes and timestamps are kept only where the destination lets Immich set them.** Elsewhere the copy carries the data alone, and verification still compares every file's size before the source is emptied.
- **Only Immich may modify the originals folders during relocation.** Other services must not write to those folders until the transfer finishes.
- **Immich is down for the whole move.** The **Photo Storage** health check says it is moving, and the service log has `Moving originals: <from> -> <to>`. A failure shows in the same check and Immich does not start. Completion remounts before the API starts; applied-state writes alone cannot interrupt marker cleanup.
- Obsolete source masks disappear in that final remount. A settled dependency-recovery retry needs no transfer views and does not replay the move.

**Immich does not run without the volume its originals are on.** If the grant is revoked, changed to read-only, or the volume is offline, `main` starts no daemon and returns only a failing **Photo Storage** check that says which. Started without it, Immich would find its folders empty and refuse to start, or report every photo missing. The same applies to the volume being moved _from_ while a move is pending.

**Network volumes cannot hold photo storage.** StartOS presents a shared CIFS volume's files as `nobody` inside the container, so Immich can write them but not set an explicit mtime or mode. Immich sets the client's mtime on every upload, and each upload would fail with `EPERM`. Set Photo Storage Location lists a `network` grant as unavailable and refuses one, and `main` starts no daemon while `uploadLocation` is on one, with a failing **Photo Storage** check. A recorded transfer to a network volume can resume, but a refusal that clears its journal cannot start a new transfer there. Moving originals _off_ a network volume works. Network volumes remain usable as external libraries.

**"The photos are already there"** (the action's switch) records the chosen folder as the current place without moving anything. It is for a folder that already holds this Immich's originals: after a restore onto another server, where the volume has a new id, or after a drive was moved. This switch trusts the user's assertion: Immich checks its `.immich` mount sentinels, not the presence of every asset. A folder with those sentinels but missing photos can pass startup. Adoption explicitly invalidates main even when the destination was already selected.

## File Models

One model, and **Immich's own configuration is not a file** — it lives in the database, which is where this package writes it.

| File         | Volume    | Format | Modelled                | Written by                                   |
| ------------ | --------- | ------ | ----------------------- | -------------------------------------------- |
| `store.json` | `startos` | JSON   | Yes — `FileHelper.json` | Install, every init, `main`, and the actions |

| Key                      | Purpose                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------- |
| `postgresPassword`       | Generated at install; also authenticates the database dump                          |
| `primaryUrl`             | The address Immich advertises as its external domain                                |
| `smtp`                   | System SMTP, a custom server, or disabled                                           |
| `exposedSources`         | **The sole authority** for which dependency volumes get mounted                     |
| `apiKey`                 | A package-owned Immich API key, in plaintext                                        |
| `nextcloudUsers`         | Cached usernames for the action's dropdown                                          |
| `sharedVolumeNames`      | Last observed names by logical root, for Reattach Shared Volume                     |
| `dependentKeys`          | Which service owns each requested or approved key, by its hash                      |
| `uploadLocation`         | Desired shared volume id and folder, or null for the `upload` volume                |
| `uploadApplied`          | The current location of originals                                                   |
| `uploadTransfer`         | Active transfer id, source and destination; prevents retargeting during cleanup     |
| `uploadAdoptionRevision` | Invalidates main on explicit adoption; cleanup completion has a derived observation |
| `volumeAliases`          | Requested logical-root-to-physical-volume bindings                                  |
| `appliedVolumeAliases`   | Validated bindings used by mounts and library actions                               |

`externalLibraries` is a superseded key, read only by the `3.1.0:1` migration that moved authority to `exposedSources`.

### Settings written straight to the database

Immich reads its configuration once at bootstrap, out of `system_metadata`. Two settings are turned off by writing that row **directly in PostgreSQL** rather than through Immich's API:

| Setting           | Written           | Why                                                                                                    |
| ----------------- | ----------------- | ------------------------------------------------------------------------------------------------------ |
| `newVersionCheck` | off, every start  | Updates arrive as StartOS package versions, not from upstream                                          |
| `backup.database` | off, install only | StartOS takes the database dump; Immich's own dumps would duplicate it onto the volume being backed up |

**Database dumps are the admin's to turn back on**, under Administration → Settings → Backup Settings, and the package leaves that choice alone. Immich writes them to the `upload` volume, so they ride along in every StartOS backup. In exchange they give nightly restore points and a database-only restore from Immich's own Maintenance page.

**The direct write exists because the API cannot be used yet.** Immich's config endpoint is admin-key-gated, and on a fresh install there is no admin until you complete sign-up — so a write through the API could never run before Immich first reads its config. The trade-off is that this bypasses the update API and depends on the schema staying stable, which is why a version bump has a checklist attached.

Everything else Immich exposes is yours, edited in its own admin UI. On every start the package re-asserts only `newVersionCheck`, plus the external domain and SMTP when you have set them.

## Dependencies

Three, all optional, and each declared only while it is switched on as a photo source.

| Dependency     | Kind     | Version                     | Required when                               |
| -------------- | -------- | --------------------------- | ------------------------------------------- |
| `nextexplorer` | `exists` | `>=2.2.7:0`                 | NextExplorer is on as a photo source        |
| `filebrowser`  | `exists` | `>=#quantum:2.0.2-stable:3` | FileBrowser Quantum is on as a photo source |
| `nextcloud`    | `exists` | `>=33.0.6:1`                | Nextcloud is on as a photo source           |

Every source volume is mounted read-only. NextExplorer's volume root holds one directory per drive, so its folders start with the drive name (`Files/Photos`). `exists` rather than `running`, because Immich reads the files off the volume and does not need the other service up.

## Network Access and Interfaces

One interface, serving the web app, the API, and the mobile apps.

| Interface | Id   | Type | Port | Description                                              |
| --------- | ---- | ---- | ---- | -------------------------------------------------------- |
| Web UI    | `ui` | ui   | 2283 | The Immich web interface for managing your photo library |

The port is bound on the `ui-multi` MultiHost and is not masked. The mobile apps take the same address.

**The primary URL is a separate setting from the addresses.** Immich embeds it in public share links, so it has to be an address that works for whoever you send a link to — see [Set Primary URL](#actions). Open UI prefers the primary URL when the viewer's connection can reach it.

## Installation and First-Run Flow

**Install brings the whole stack up once, to completion, before the service ever starts.** That run is what makes Immich apply its database migrations and create `system_metadata`; the enforced defaults are then written into that row, so the suppressed settings are in effect on the very first user-facing boot rather than the second. It is allowed ten minutes.

No credential is shown, and no task is raised on a fresh install. **The first account you create in the web UI becomes the administrator** — Immich's own sign-up flow, not something this package drives.

When no primary URL is stored, init stores the preferred address: a public domain, HTTPS first, else the `.local` address, else the first one offered. Several of the package's own oneshots do nothing until that admin exists: creating the package's API key, and pushing the external domain and SMTP into Immich's config all need an admin key, so they no-op and retry on each start until sign-up is done.

## Actions

Ten actions: seven you run, in three groups, and three hidden ones that let other services use an Immich account once you approve.

### Set Primary URL

Chooses which published address Immich advertises as its external domain.

- **What it changes:** `primaryUrl` in `store.json`; a oneshot pushes it into Immich's config on the next start.
- **Cost:** seconds, then a restart.
- **A stored URL follows its hostname.** If the address moves to another port or scheme, Immich uses the new one without asking.
- **Repeat safety:** idempotent.
- **This is what public share links are built from.** A link generated while the wrong address was set keeps pointing at that address.

### Configure SMTP

Sets up outbound email for Immich's notifications.

- **What it changes:** `smtp` in `store.json`; pushed into Immich's config on the next start.
- **Cost:** seconds, then a restart.
- **Repeat safety:** idempotent; the form is pre-filled.
- **Choosing "disabled" leaves Immich's existing credentials in place** rather than clearing them — it stops this package managing the setting, it does not turn email off inside Immich.

### Reset Admin Password

Generates a new password for the admin account. Run it when locked out.

- **Asks for confirmation first:** the current password stops working, and the new one is shown only once.
- **Cost:** seconds. Only while running, since it goes through Immich's API.
- **Repeat safety:** safe to re-run; each run generates a fresh password.
- **It fails with a clear error if no admin exists yet** — that is the sign-up flow not having been completed, not a fault.

### Storage — Set Photo Storage Location

Chooses where the originals are kept: Immich's own storage, or a folder on a shared volume. See [Keeping uploads on a shared volume](#keeping-uploads-on-a-shared-volume).

- **What it changes:** `uploadLocation` in `store.json`; the next start moves the originals and remounts.
- **Cost:** seconds to save, then a restart during which Immich is down until the move finishes — minutes to hours, by library size and drive speed.
- **Shared volume choices** are the volumes granted to Immich, stored by id. Read-only grants are listed but cannot be chosen. The folder defaults to `immich`.
- **Repeat safety:** saving the current location again does nothing. Once a transfer starts, another location or adoption is refused until it finishes; the source may already be partly emptied. Empty-folder and space refusals before copying leave the action available to choose a different destination. Folder paths are normalized before comparison, so `immich` and `immich/.` are the same location.
- **It asks for nothing when Immich is stopped**; the move happens at the next start.

### External Libraries — Connect Photo Sources

Chooses which other StartOS services Immich may read from.

- **What it changes:** `exposedSources` in `store.json`, and through it the package's dependencies and the server container's read-only mounts.
- **Cost:** seconds, then a restart to attach or detach the mount.
- **Repeat safety:** idempotent. Turning a source off detaches the mount; **the files themselves are never touched**, since they belong to the other service.
- **Switching a source on only makes the files reachable.** Immich still has to be told to index them, which is the next action — or the same thing in Immich's own admin UI.

### External Libraries — Manage External Libraries

Creates and removes the Immich libraries that point at those mounted paths.

- **What it changes:** Immich's own library records, through its API.
- **Cost:** seconds. Only while running.
- **Removing a library deletes it from Immich** — its photo records, not the source files.
- **A library's owner is fixed when it is created** and cannot be changed afterwards.
- **Shared volume is offered as a source once Immich has been granted one.** Pick the volume and list folders inside it, or leave the list empty to index the whole volume. The paths it writes are `/mnt/volumes/<volume id>[/<folder>]`. Paths that the folder form cannot represent remain Custom paths, including folders containing Unicode or punctuation outside its grammar. **Custom paths are shown and entered as `/mnt/volumes/<volume name>/…`** and saved with the id of the granted volume of that name; an unchanged path under a volume Immich no longer has is kept as it is. The form captures the volume-name mapping; if names or grants change while it is open, reopen it before saving. Unchanged displayed paths retain their recorded IDs even when a name is also another volume's ID.
- **Rows are applied independently.** A row Immich rejects — usually an import path whose source was disconnected — leaves the other rows and the deletions applied, and the error names the libraries that failed.
- Nextcloud users are offered from a cached list, because the action cannot see the mount itself.

### External Libraries — Reattach Shared Volume

Mounts a granted volume, typically the copy StartOS restored from a backup with a new id, at the path of a volume Immich no longer has, so the external libraries on the missing volume find their photos again.

- **What it changes:** `volumeAliases` requests a binding in `store.json`. With the API stopped, `before-server` checks that the change would leave no indexed logical root unmounted, including trashed assets. It then advances `appliedVolumeAliases`, which restarts main to mount the replacement at the missing volume's root. **Nothing Immich recorded changes**: photo paths, sidecars, checksums, import paths and exclusion patterns all keep the missing volume's id, so every photo keeps its identity, albums, faces and favorites, and every exclusion matches as before.
- **Why not the API:** changing a library's import path there makes the next scan trash every photo and import it again under a new asset identity.
- **Cost:** seconds to choose; startup passes to validate and then remount. Only while running.
- **Offered:** a missing logical root appears by its last observed name (`sharedVolumeNames`, in the package backup) and the libraries that use it. A replacement is an unreserved grant with no library or photo records under its current root, including trash. Requested and applied bindings both reserve their targets. Import paths are normalized before identifying roots.
- **A failed check keeps the current mounts and the request.** The API starts on the applied bindings; the **Reattach Shared Volume** health check names conflicting volumes or a query failure. Choose another replacement, or restart to retry. No library paths, checksums or exclusion patterns are rewritten.
- **Applied bindings survive grant changes.** Regranting the original never switches existing libraries away from their replacement. The original remains available by name at its separate root. To select it again, first revoke the replacement's grant and use Reattach Shared Volume with the unused original; this removes that alias. If the replacement also holds uploaded originals, configure Photo Storage first.

### Connecting other services (hidden)

**A service that depends on Immich uses an account only after you approve it.** It generates its own API key and sends only the key's SHA-256; Immich never holds a usable secret.

- **Request Access** (`request-access`), run by the service: the key's hash and the permissions it needs, from `album.read`, `album.statistics`, `asset.read`, `asset.statistics`, `asset.update`, `asset.view`, `face.read`, `memory.read`, `person.read`, `person.statistics`, `tag.read` and `user.read`. `asset.update` is the one write, requested only when the service's user opts in: it lets the key change the date, location, description, rating, favourite and other details of any photo or video in the account, and archive or hide them, many at once, which Immich cannot undo. Nothing that uploads, downloads, deletes or shares is grantable. It normally raises an `important` task on Immich's page, whose reason says when the request would change photos. The result's value is the pending request's id; a recorded grant returns no result. Runs in any state.
- **Approve Access** (`approve-access`), run by you from that task: shows the service and the permissions it asked for, read-only, and you choose the account or deny. A request that includes `asset.update` is marked "can change photos", and while one is pending the form opens with a warning that spells out what it allows. Approval inserts the key into Immich's `api_key` table — Immich's API creates keys only for the account calling it — named `StartOS: <service id>` in that account's API Keys list. It replaces any key the same service already holds for the same account. Only you can open its form or run it; no service can approve its own request. Approval is bound to the service, key hash and permissions shown when the form opened; a replacement request with different permissions requires opening a new form. Only while running.
- **Revoke Access** (`revoke-access`), run by the service: deletes one of its keys or withdraws one of its requests, by hash, or all of them with no hash. Idempotent. Only while running.

**The service's identity comes from StartOS**, never from its input, so a service can see and remove only its own keys and requests. `store.json`'s `dependentKeys` records which service owns each. The service learns it was approved when its key starts working, and which account it got from `GET /api/users/me`.

**A request can carry a `label`**, such as the account or person the key is for: at most 64 characters, without angle brackets or control characters. It is display-only, shown after the service's id in the task and the approval form, and never used for the key's name or to identify the service. A repeat of the same key hash keeps the first label.

**A service that passes `noTask` raises the task on its own page instead.** It sets `request` to the pending request's id and uses a one-shot `input-not-matches` trigger that accepts that `request`. The service clears its task if it withdraws the request. A retry with the same task owner returns the same id; to change who raises the task, withdraw the request first.

**A service's own task can propose the account**, by its email in the form's hidden `account` field, compared without regard to case. The form then opens with that account selected, and you can change it before submitting. A missing or unrecognized email selects nothing.

**The approval form marks each account with the services that already hold a key in it**, because approving replaces the key the requesting service already has in the chosen account. When it does, the result names the service whose key was replaced.

**On every start, Immich revokes the keys and drops the requests of services no longer installed**, and forgets keys you revoked in Immich yourself. Cleanup and access actions share a runtime lock covering both the ownership record and database changes. A key can also be revoked any time under Account Settings → API Keys in its account.

## Tasks

Two tasks.

| Task            | Severity    | Raised when                                                         | Cleared when                                                  |
| --------------- | ----------- | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| Set Primary URL | `critical`  | The stored primary URL's hostname is no longer one of its addresses | The hostname returns, or the action picks another             |
| Approve Access  | `important` | A service requests access without `noTask` — one task per request   | You approve or deny that request, or the service withdraws it |

Init stores an address when none is stored, so this fires only when the hostname in use goes away, or when there is no address to store at all. `critical` because the stale value keeps being embedded in public share links, which fail for whoever receives them.

## Health Checks

Seven checks, and at most four are displayed.

| Check                 | Displayed                | Method                                                     | Grace |
| --------------------- | ------------------------ | ---------------------------------------------------------- | ----- |
| `postgres`            | Hidden                   | `pg_isready`                                               | —     |
| `valkey`              | Hidden                   | `valkey-cli ping`                                          | —     |
| `immich-ml`           | Hidden                   | Its port is listening                                      | —     |
| `immich-server`       | "Web Interface"          | Port 2283 is listening                                     | 40 s  |
| `shared-volumes`      | "Shared Volumes"         | Which granted volumes mounted, at start                    | —     |
| `upload-location`     | "Photo Storage"          | Where the originals are, or the move in progress           | —     |
| `volume-reattachment` | "Reattach Shared Volume" | Unapplied request, retaining the current mounts on failure | —     |

**Reattach Shared Volume exists only while a request is unapplied.** It reports validation progress or failure and gates nothing. A failure leaves the API on the applied bindings; restart to retry or choose another replacement.

**Photo Storage exists while originals are on a shared volume or being moved.** It reads _loading_ during a move, success naming where they are, and failure with the reason when a move cannot be done or the volume is unusable. When it is the only check shown, Immich has not been started: see [Keeping uploads on a shared volume](#keeping-uploads-on-a-shared-volume).

**Shared Volumes exists only while a shared volume is granted.** It is decided once, when the volumes are mounted: success lists the volumes by name, failure names the ones that were offline. It gates nothing. Restart Immich once an offline volume is back.

**Offline records are subject to Immich's trash retention.** The next library scan moves photos on an unreachable volume to the trash marked offline. Restarting with the volume available and rescanning before retention expires restores the records with their albums intact. Once retention expires, Immich permanently deletes those records, including album membership, favorites and face assignments; being offline prevents deleting the originals, not their database records. Disabling trash permits cleanup on the next deletion check. This covers an offline volume and a revoked grant alike.

`postgres` and `valkey` gate the server — so a service that sits in "starting" is waiting on one of the two checks you cannot see. **`immich-ml` gates nothing.** Immich polls the ML server itself and logs it going healthy and unhealthy, and this package supports hardware where that container never starts at all, so gating the server on it would turn a degraded install into a dead one.

A dependency reporting anything but success stops the server, which then reboots from scratch rather than resuming — a boot that takes minutes on a small board therefore cannot survive a probe that reports down while the service is merely busy. Both port checks are given 10 s rather than the SDK's 1 s default, and `pg_isready` 15 s rather than its own 3 s. Those are the ceilings past which the dependency really is unavailable; nothing here rides out a miss.

A web-interface failure after the grace period is the application: most often the database refusing the connection, or a migration still running on a large library. The service logs name it.

**A healthy service with search or faces not working is the ML container**, not the server. That is where an accelerator mismatch shows up — the stack runs and serves photos regardless.

## Backups and Restore

Mixed, and the exclusion is the important part.

- **`db` is dumped, not copied.** `Backups.withPgDump` takes a logical dump, authenticating with the password from `store.json`, with the vector extension preloaded so the index types restore.
- **`upload` and `startos` are copied.** They hold the originals kept on package storage and the package's own state, respectively.
- **Thumbnails and transcoded videos are excluded.** The backup skips the owner folders under `thumbs/` and the `<asset-id>.mp4` transcodes under `encoded-video/`. It preserves the `.immich` mount markers required for startup and the `<uuid>-MP.mp4` motion-photo originals. The restored database still lists the omitted files, so Immich's **Missing** jobs skip them. Follow [Rebuild previews after a restore](instructions.md#rebuild-previews-after-a-restore) once the originals are available.
- **Originals kept on a shared volume are not in this backup.** With Set Photo Storage Location pointing at a shared volume, the backup holds the database and settings but not the photos and videos themselves. Back the volume up on its own, and restore both: a restore of Immich alone gives a library whose photos are all missing. On another server the volume has a new id, so after restoring, run the action with "the photos are already there" switched on.
- **`model-cache` is excluded.** The models are re-downloadable, and including them would add gigabytes to every backup for nothing.
- **External library files are never in this backup.** They live on the source service's volume, and that service backs them up; a shared volume is backed up on its own. A shared volume restored on another server has a new id: grant it to Immich and run Reattach Shared Volume before adding any library on it.

**Expect this backup to be large** if the originals are on package storage. The ML models re-download on first use.

## Limitations and Differences

1. **The variant is chosen by StartOS, not by you**, from the machine's hardware — and only the ML image varies.
2. **Integrated AMD GPUs fall back to the CPU build** rather than attempting ROCm.
3. **Only `generic` builds for aarch64.** All three accelerator variants are x86_64.
4. **Immich's version check is held off, and its own database dumps start off**, both written directly into the database rather than through its API. Dumps can be turned back on in Immich's admin UI.
5. **The first account created is the administrator**, and no credential is generated for you.
6. **Several package features do nothing until sign-up is complete** — the API key, external domain, and SMTP all need an admin to exist.
7. **External library files are never copied**, so they are not in this package's backup. They are read-only except on a shared volume granted read/write.
8. **A library's owner cannot be changed** after it is created.
9. **Choosing "disabled" SMTP does not clear Immich's existing credentials.**
10. **A service you uninstall keeps its key until Immich next starts**, unless it revokes the key itself.
11. **Edits to an external-library photo's date, location, description or rating don't last**, whether made in Immich or by a service with `asset.update`. Immich keeps an edit in a sidecar file beside the photo, which fails on the read-only mount without failing the job, so the metadata re-read that follows restores the original's values within seconds. Photos in Immich's own library keep their edits, and so do photos on a shared volume granted read/write.
12. **Permanently deleting a photo in Immich deletes its file from a shared volume granted read/write.** Grant read-only to rule that out.
13. **Only originals move to a shared volume.** Thumbnails, transcodes, profile pictures and Immich's own database dumps stay on internal storage.
14. **Immich is down while originals are moved**, and does not run at all without the volume they are on.
15. **Originals on a shared volume are not in Immich's StartOS backup.**
16. **Immich's own library settings show a shared volume by its id**, as `/mnt/volumes/<volume id>`. Manage External Libraries shows it by name.
17. **A restored shared volume is a new volume with a new id.** External libraries on the original find their photos again only after Reattach Shared Volume mounts it in the original's place.
18. **Offline photos can lose their Immich records after trash retention expires.** The originals remain, but re-importing does not restore their album membership, favorites or face assignments.

---

## Quick Reference for AI Consumers

```yaml
package_id: immich
image: ghcr.io/immich-app/immich-server # plus immich-machine-learning, postgres, valkey
architectures:
  - x86_64
  - aarch64 # generic variant only; cuda, rocm and openvino are x86_64
subcontainers:
  - immich-server # the application; the one to attach to
  - immich-ml # machine learning; the only image that varies by variant
  - postgres # vector-extension build
  - valkey # job queue and cache
volumes:
  upload: /usr/src/app/upload (server)
  db: /var/lib/postgresql (postgres)
  model-cache: /cache (immich-ml)
  startos: host side (store.json)
shared_volumes: /mnt/volumes/<volume id> (server) # every granted volume; read-only or writable as granted; ids, so renames change no path
upload_location: # set-upload-location; <folder>/{library,upload} of a shared volume mounted over /usr/src/app/upload/{library,upload}; only those two folders masked in /mnt/volumes; no transfer views while the API runs
file_models:
  - store.json # Immich's own config lives in its database, not a file
startos_managed_env_vars:
  - POSTGRES_DB
  - POSTGRES_USER
  - POSTGRES_PASSWORD
  - POSTGRES_INITDB_ARGS
  - DB_HOSTNAME
  - DB_USERNAME
  - DB_PASSWORD
  - DB_DATABASE_NAME
  - REDIS_HOSTNAME
  - MACHINE_LEARNING_MODEL_REVISION # v2, on immich-ml
dependencies: # all optional, exists; declared only while switched on as a photo source
  - nextexplorer # /mnt/nextexplorer, read-only
  - filebrowser # /mnt/filebrowser, read-only
  - nextcloud # data subpath only, at /mnt/nextcloud/data, read-only
interfaces:
  ui: { type: ui, port: 2283 }
actions:
  - set-primary-url
  - configure-smtp
  - reset-admin-password # only-running
  - connect-sources # External Libraries group
  - external-libraries # External Libraries group; only-running
  - reattach-shared-volume # External Libraries group; only-running; mounts a granted volume at a missing volume's path
  - set-upload-location # Storage group; moves originals at the next start
  - request-access # hidden; dependent services only
  - approve-access # hidden; user only, through its task; only-running
  - revoke-access # hidden; dependent services only; only-running
tasks:
  - { action: set-primary-url, severity: critical } # while the stored URL's hostname is not published
  - { action: approve-access, severity: important } # one per pending request Immich owns
health_checks:
  - postgres # hidden
  - valkey # hidden
  - immich-ml # hidden
  - immich-server # displayed "Web Interface"
  - volume-reattachment # displayed "Reattach Shared Volume"; only while a requested binding is unapplied
  - upload-location # displayed "Photo Storage"; only while originals are on a shared volume or being moved
  - shared-volumes # displayed "Shared Volumes"; only while a shared volume is granted
```
