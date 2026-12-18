# Updating the upstream version

Immich is pulled in as pinned upstream images — there is no Dockerfile in this repo. Three sources are pinned independently in `startos/manifest/index.ts`: the Immich application itself (which drives both `immich-server` and `immich-machine-learning`), the Postgres sidecar, and the Valkey sidecar.

## Determining the upstream version

### Immich

GitHub: <https://github.com/immich-app/immich>

```sh
gh api 'repos/immich-app/immich/tags?per_page=100' --jq '.[].name'
```

Choose the newest stable tag, excluding prereleases, and confirm its server and all four machine-learning image tags resolve before pinning it. Do not rely on GitHub's “Latest” release badge.

The pin is `IMMICH_VERSION` near the top of `startos/manifest/index.ts`. It feeds every `immich-server` and `immich-machine-learning` image tag (`generic`, `cuda`, `rocm`, `openvino`) — bump it in one place and all variants follow.

### Postgres sidecar

The image `ghcr.io/immich-app/postgres` is built by Immich themselves. The pin lives at `images.postgres.source.dockerTag` in `startos/manifest/index.ts`.

**Read the recommended `database:` image from `docker/docker-compose.yml` at the Immich release we ship, not `base-images/postgres/versions.yaml`.** Set `IMMICH_VERSION` to the `v`-prefixed tag from the manifest.

```sh
gh api "repos/immich-app/immich/contents/docker/docker-compose.yml?ref=${IMMICH_VERSION}" \
  --jq '.content' | base64 -d | grep 'immich-app/postgres'
```

In the package's pin, `-pgvectors0.2.0` names **pgvecto.rs** (the `vectors` extension), not pgvector (the `vector` extension). The image includes pgvector through its `pgvector/pgvector` base image.

**A Postgres major or VectorChord version change is a database migration, not a pin refresh.** From v4.0.0, Immich's compose file pins `19-vectorchord1.5.0`, while Immich still supports Postgres 14 and VectorChord 0.4.3 (`POSTGRES_VERSION_RANGE` and `VECTORCHORD_VERSION_RANGE` in `server/src/constants.ts`). Leave the pin on `14-vectorchord0.4.3-pgvectors0.2.0` until that migration is designed, and confirm on each bump that those ranges still admit it. See [#16](https://github.com/Start9Labs/immich-startos/issues/16).

### Valkey sidecar

GitHub: <https://github.com/valkey-io/valkey>

```sh
gh release view -R valkey-io/valkey --json tagName -q .tagName
```

Pin the newest exact `9.<minor>.<patch>-alpine` tag. To confirm it is published on Docker Hub:

```sh
curl -fsSL "https://hub.docker.com/v2/repositories/valkey/valkey/tags?page_size=20&ordering=last_updated" | jq -r '.results[].name'
```

The pin lives at `images.valkey.source.dockerTag` in `startos/manifest/index.ts`.

## Applying the bump

1. Bump `IMMICH_VERSION` in `startos/manifest/index.ts`. It drives both the `immich-server` and the `immich-machine-learning` image tags across every variant.
2. The Postgres and Valkey sidecars have independent tags; update `postgres.source.dockerTag` and `valkey.source.dockerTag` in the same manifest only if you intend to bump them.
3. On every Immich version bump, verify the assumptions that `enforceSystemConfigDefaults` (in `startos/utils.ts`) relies on. It writes directly into `system_metadata[system-config]` via `psql` to suppress `newVersionCheck.enabled` and `backup.database.enabled` before any admin account exists. Confirm:
   - Table `system_metadata (key varchar PK, value jsonb)` still present (`server/src/schema/tables/system-metadata.table.ts`).
   - `SystemMetadataKey.SystemConfig` still equals `'system-config'` (`server/src/enum.ts`).
   - Paths `newVersionCheck.enabled` and `backup.database.enabled` still booleans with the same meaning (`server/src/dtos/config.dto.ts`).
   - Config still stored as a partial merged with defaults (`server/src/utils/config.ts`: `buildConfig`, `updateConfig`).

   If any of those move, update `enforceSystemConfigDefaults` accordingly.

4. On every Immich version bump, verify what the direct `api_key` and `user` queries in `startos/utils.ts` rely on: the package's own keys (`withTempApiKey`, `ensureApiKey`) and the keys other services hold (Request, Approve and Revoke Access). Confirm:
   - `api_key` still has `id`, `name`, `key` (`bytea`, the SHA-256 of the secret, which is how Immich authenticates a key), `"userId"` and `permissions` (`character varying[]`) (`server/src/schema/tables/api-key.table.ts`, `server/src/services/auth.service.ts`).
   - `user` still has `id`, `email`, `name`, `"isAdmin"`, `"createdAt"` and `"deletedAt"`, and deleting an account still sets `"deletedAt"` (`server/src/schema/tables/user.table.ts`, `server/src/services/user-admin.service.ts`).
   - `album.read`, `album.statistics`, `asset.read`, `asset.statistics`, `asset.view`, `face.read`, `memory.read`, `person.read`, `person.statistics`, `tag.read` and `user.read` still exist under those names and still grant only reads (`server/src/enum.ts`, `server/src/controllers/`). With `asset.update` they are `dependentKeyPermissions` in `startos/utils.ts`, and services pass them by name.
   - `asset.update` still only changes existing assets' details and visibility, through the single and bulk `PUT`/`PATCH /api/assets` routes and asset metadata, as the warning in `startos/actions/approveAccess.ts` says (`server/src/controllers/asset.controller.ts`, `server/src/dtos/asset.dto.ts`). If it grows, widen that warning in every locale.

5. On every Immich version bump, verify that `DERIVED_FILE_EXCLUDES` in `startos/utils.ts` still matches only derivatives, not `.immich` mount markers or `<uuid>-MP.mp4` motion-photo originals (`server/src/cores/storage.core.ts`, `server/src/services/storage.service.ts`). Confirm the Job Queues steps in `instructions.md` still rebuild thumbnails and transcodes when their database records already exist (`server/src/services/media.service.ts`, `server/src/repositories/asset-job.repository.ts`).
6. Confirm the default `machineLearning.urls` in `server/src/dtos/config.dto.ts` still reaches the bundled ML service. `createCoreSubs` maps the default hostname to loopback without overriding the administrator's URL list. On an upgrade with custom ML URLs, confirm the list survives unchanged and remains editable after restart.
