# Immich

## Documentation

- [Immich documentation](https://github.com/immich-app/immich/tree/main/docs/docs) — the upstream documentation source covering the web UI, mobile apps, libraries, machine learning, and the REST API.

## What you get on StartOS

- A full Immich stack — the Immich server, its machine-learning sidecar, a Postgres database with the vector extensions Immich needs, and a Valkey cache — exposed as the **Web UI** interface.
- Photo and video storage on a dedicated `upload` volume, included in StartOS backups with the database but without thumbnails and transcoded videos — or, if you choose, on a StartOS **shared volume** such as an external drive.
- A hardware-acceleration variant (`generic`, `cuda`, `rocm`, `openvino`) chosen **automatically** by StartOS from the GPU it detects — there is no manual picker. NVIDIA GPUs get `cuda`, discrete AMD GPUs get `rocm`, Intel GPUs get `openvino`, and everything else gets the CPU-only `generic`. **Integrated AMD graphics (such as the Radeon 680M in many Ryzen mini-PCs and laptops) deliberately get `generic`, not `rocm`** — ROCm is unreliable on integrated GPUs and would leave machine learning broken. **NVIDIA acceleration also depends on your StartOS image:** the `cuda` variant is used only when StartOS was installed from a `-nvidia` image (which ships the NVIDIA driver); on the standard or `-nonfree` images an NVIDIA card isn't detected and Immich uses `generic`. Immich's machine-learning features (smart search, facial recognition) need a modern CPU — `x86-64-v2` on x86 servers, or any `aarch64` board. On older x86 hardware the machine-learning container won't start, but the rest of Immich keeps working. Immich is resource-intensive: expect substantial CPU and RAM use while it indexes your photo library for the first time.
- Photos you already keep on a StartOS **shared volume** can be shown in Immich without copying them.
- Optional integration with **NextExplorer**, **FileBrowser Quantum** and **Nextcloud** as sources for external photo libraries.

## Getting set up

1. Open the **Web UI** interface and create your first account. The first user to sign up becomes the administrator.
2. Run the **Set Primary URL** action and pick which of your Immich URLs you want to advertise to clients. Immich embeds this URL in public share links for albums and assets. On install Immich picks one for you (a public domain if the Web UI has one, otherwise the `.local` URL); change it if you've added a clearnet domain or want public links to use Tor. Open UI prefers the primary URL when your connection can reach it.
3. Install the Immich mobile app on your phone, point it at any of Immich's URLs, and sign in with the account you just created to start backing up photos.

## Using Immich

### Actions

Saving **Set Primary URL**, **Configure SMTP**, **Set Photo Storage Location**, or **Connect Photo Sources** restarts Immich automatically to apply the change, so it will be briefly unavailable; if Immich is stopped, the change applies the next time you start it. **Manage External Libraries** and **Reset Admin Password** take effect right away, with no restart.

- **Set Primary URL** — pick which Immich URL is advertised as the external domain in public share links. If the URL you previously chose is later removed (for example, you disable Tor), Immich raises a critical task asking you to pick a new one. If only its port or scheme changes, Immich follows it.
- **Configure SMTP** — turn on email notifications for password resets, album invitations, and the like. You can use StartOS's system SMTP, supply your own credentials, or leave SMTP disabled.
- **Connect Photo Sources** — choose whether Immich is allowed to read files from **NextExplorer**, **FileBrowser Quantum** and/or **Nextcloud** (the source service must be installed). Turning a source on mounts its files into Immich read-only so they can be used as an external library. This is separate from creating a library on purpose: once a source is connected, any Immich administrator can add their own external library against it from inside Immich (Administration → Libraries) and choose which user owns it — which is how you give another user a library of their own, or set one up without the admin having one. Turning a source back off removes the mount but does not delete any library that used it.
- **Manage External Libraries** — a live editor over Immich's external libraries (available only while Immich is running). It shows the libraries Immich actually has — including any you created in Immich's own admin UI — and changes you make here are applied straight to Immich: adding a row creates a library, editing a row updates it, and **removing a row deletes that library from Immich** (its photo records, not your source files). For each library pick the **Immich User** that owns it from the dropdown (the user whose timeline the photos appear in; defaults to the admin — this can't be changed after the library is created), a **Name**, and the **Source**. The source is a **Shared volume** (give Immich access to it first, see below; pick the volume and list folders in it, or leave the list empty for the whole volume), or **NextExplorer**, **FileBrowser Quantum** or **Nextcloud** (connect it first with Connect Photo Sources; for NextExplorer, start each folder with the drive name, e.g. `Files/Photos`; for Nextcloud, also pick the user whose files to read from the dropdown) with a list of one or more **folders**, or **Custom paths** for libraries that span several Nextcloud users, mix sources, or use other paths. Note: the Immich User is _who sees the photos_, while the Nextcloud user is _whose files are read_ — they can differ. Every library Immich has is shown here, including ones you set up in Immich's own UI, so you can manage them from either place.
- **Set Photo Storage Location** — choose whether the photos and videos uploaded to Immich, such as your phone's backups, are kept on Immich's own storage or on a shared volume. See [Keeping your photos on a shared volume](#keeping-your-photos-on-a-shared-volume).
- **Reset Admin Password** — generate a new random password for the administrator account and display it once. It asks for confirmation first, since the current password stops working. Use this to rotate the password or recover if you've lost it.

### Connecting other services

When another service requests access to Immich, open the **Approve Access** task, shown on Immich's page or on the page of the service that asked. Review the requesting service and its permissions, then choose the Immich account it may use or select **Deny**. If the service's suggested email matches an Immich account, that account is already selected; check it is the one you mean to share. A request marked **can change photos** also lets the service change the dates, locations and other details of any photo or video in that account, and archive or hide them, which Immich cannot undo. Permissions are approved together, not individually. If the request changes while the form is open, reopen the task before approving it.

Approved keys appear under **Account Settings → API Keys** in the chosen Immich account, named `StartOS: <service id>`. Revoke a key there to stop its access. An account marked **has a key from** a service is already connected to it, and approving another request from that service for the same account replaces its key. Disconnecting from the other service should revoke its key too; if an uninstalled service leaves a key behind, Immich removes it the next time it starts.

### Keeping your photos on a shared volume

Photos and videos you upload — from the phone app's backup or the browser — are kept on your server's internal storage unless you say otherwise. To keep them on a shared volume instead, for example a large external drive:

1. In StartOS, open **System → Shared Volumes** and create a volume, or pick one you already have.
2. Give Immich **Read/write** access to it, either there or on this service's **Shared Volumes** tab.
3. Run **Set Photo Storage Location**, choose **Shared volume**, pick the volume, and keep or change the folder (default `immich`). Its `library` and `upload` folders must be empty; other folders are left alone.

Immich restarts and **moves the photos and videos it already has** to the new place before it comes back. The same happens in the other direction if you later switch back to Immich's own storage, or to a different volume.

Things to know:

- **Immich is unavailable during the move**, which can take hours for a large library. The **Photo Storage** health check says when it is moving and when it is done. Do not unplug the drive or shut the server down before then. If interrupted, Immich resumes the recorded transfer on its next start. Once a transfer starts, finish it before choosing another location or adopting a folder; its old source may already be partly emptied. Do not modify the originals folders from another service during a move.
- **The source and destination originals must not overlap.** A move into the current `library` or `upload` tree is refused before starting; choose a different storage folder.
- **The new place needs enough free space** for everything. If it does not have it, nothing is moved, and the health check tells you how much is needed.
- **A network share (SMB) cannot hold them.** Immich records a file date on every upload, which StartOS does not allow on a network share, so Set Photo Storage Location does not offer one. If your uploads are already on a share, use the action to move them to Immich's own storage or another shared volume. A network share still works as an external library.
- **Immich does not run without that volume.** If the drive is unplugged, or you remove Immich's access or make it read-only, Immich stops and the **Photo Storage** health check says why. It starts again once the volume is back.
- **A backup of Immich no longer includes your photos and videos.** It still holds your albums, people and settings. **Back the volume up on its own**, or your photos have no backup.
- Thumbnails stay on internal storage, so browsing stays quick on a slow drive.
- **"The photos are already there; don't move anything"** is for one situation: the folder already holds this Immich's photos, for example after you restored Immich from a backup onto a new server and attached the drive. Leave it off otherwise. This trusts the selected folder: Immich checks its mount marker files, not that every photo is present.

### Photos on a shared volume

1. In StartOS, open **System → Shared Volumes** and create a volume, or pick one you already have.
2. Give Immich access to it, either there or on this service's **Shared Volumes** tab. Immich restarts by itself.
3. Run **Manage External Libraries**, add a library, choose **Shared volume** as its source and pick the volume. List the folders that hold your photos, or leave the list empty to use the whole volume. For folder names the form rejects, use **Custom paths**, such as `/mnt/volumes/Photos/Family's Trip`; existing libraries using those names stay as Custom paths.

Choose the access level with care:

- **Read** shows your photos in Immich and leaves the files alone. Changes you make in Immich to a photo's date, location, description or rating do not last.
- **Read/write** makes those changes last. It also means that **permanently deleting a photo in Immich deletes the file from the volume**, for every service that uses it.

Things to know:

- **Every Immich administrator can read the whole volume**, not only the folders you list.
- **The uploaded-original folders look empty in the shared-volume view.** Other files remain visible, even if photo storage uses the top level of the volume. Transfer-only paths are gone before Immich starts.
- **Renaming a volume in StartOS changes nothing in Immich.** Immich knows each volume by a fixed id, which is what its own library settings show in place of the name. Manage External Libraries shows the name.
- **A volume restored from a backup is a new volume.** Give Immich access to it, then run **Reattach Shared Volume**: pick the missing volume (shown by its last known name and libraries) and the restored one. Immich restarts and finds the photos again with their albums, people and favorites. Don't add a library on the restored volume first: a volume with indexed photos or libraries, including trash, or reserved for another reattachment is not offered.
- **Giving access to the original later does not switch the libraries back.** The restored copy remains their source; the original is available by name for other libraries. To switch back, revoke the copy's grant and choose the unused original in Reattach Shared Volume. If the copy also holds uploaded photos, configure Photo Storage first.
- **A failed reattachment leaves the current libraries usable.** If another edit claimed the replacement before the restart, the **Reattach Shared Volume** health check names it. Choose another unused replacement. A database error leaves the request pending; restart Immich to retry. Existing photo paths and exclusion patterns never change.
- **If a volume is offline** — an unplugged drive, a network share that is down — Immich keeps running and the **Shared Volumes** health check names what is missing. A library scan moves its photos to Immich's trash marked offline. Restart Immich when the volume is back and scan its library again **before the trash retention period expires** to restore those records. Otherwise Immich permanently removes their records, including album membership, favorites and face assignments; the source files remain. Disabling trash allows this cleanup on the next deletion check. The same limit applies after revoking a grant.
- **A backup of Immich does not include shared volumes.** Back the volume up on its own.
- This is for photos that already live on the volume. To have Immich keep what you upload there too, see [Keeping your photos on a shared volume](#keeping-your-photos-on-a-shared-volume) above.

### External library notes

External libraries managed from StartOS can only be sourced from a shared volume, NextExplorer, FileBrowser Quantum or Nextcloud — for anything else, use Immich's own library settings. Connecting a source makes that service's files readable by every Immich administrator — for Nextcloud, every user's files, but not its configuration — so only connect sources you're comfortable exposing to your Immich admins. Manage External Libraries and Immich's own library settings are two views of the same libraries, so a change in either place shows up in the other; removing a library from the StartOS action deletes it from Immich outright. If a shared volume is renamed or its grant changes while Manage External Libraries is open, reopen the form before saving.

If you turn a source off in Connect Photo Sources while a library still points at it, that library's folders stop existing and Immich rejects them. Your other changes are still saved — the error afterwards names just the libraries that could not be. Either turn the source back on, or remove the stale library's row.

Library exclusions do not support extended glob patterns (extglobs). For example, use `**/{Private,Personal}/**` rather than `**/@(Private|Personal)/**` to exclude either folder name.

Changing a photo's date, location, description or rating only lasts for photos you uploaded to Immich. For a photo in an external library, Immich puts the original values back within seconds, because it cannot save changes next to files that StartOS shares with it read-only. The exception is a shared volume you gave Immich **Read/write** access to.

### Things StartOS manages for you

A few Immich settings are reasserted by StartOS on every start and cannot be changed from the Immich admin UI:

- The "new version available" banner is suppressed — StartOS manages Immich updates.
- The external domain is set from the **Set Primary URL** action above.

All other Immich settings — users, storage templates, machine-learning tuning, job queues, jobs, sharing — are configured normally from inside the Immich admin UI.

Immich's own scheduled database dumps start off, because StartOS backups already include the database. You can turn them on under **Administration → Settings → Backup Settings** if you want nightly restore points you can restore from Immich's Maintenance page. The dumps are stored with your photos, so they also make StartOS backups larger.

### Rebuild previews after a restore

1. Make sure Immich can read the originals. If you keep photos on a separate volume or service, restore and reconnect that source first. Restore any items from **Trash** that you want to rebuild; the jobs skip items still in Trash.
2. In Immich, sign in as an admin and open **Administration → Job Queues**. Choose **All** on **Generate Thumbnails** and on **Transcode videos**. Do not choose **Missing**: Immich still has database entries for files left out of the backup.
3. Let both jobs finish. Blank tiles and some videos that won't play are expected while the jobs run; large libraries can take hours. If a job is interrupted or you reconnect another source or recover more items from Trash later, run the jobs again.
