# Releasing `prisma-studio-next`

This repository supports three release paths. The two CI paths publish from `main` using npm
trusted publishing through GitHub OIDC; the third is a local escape hatch. All publish the
root package as `prisma-studio-next`.

`prisma-studio-next` is published alongside `prisma-sharding` as an unscoped npm package. It
is a fork of Prisma's `@prisma/studio-core`; see `NOTICE` for upstream attribution, which the
rename does not affect.

## One-Time Setup

1. **Claim the package name.** `prisma-studio-next` is unscoped, so the name must still be
   available on npm and owned by the publishing account before the first release. Check with
   `npm view prisma-studio-next` — a `404` means the name is free.

2. **Configure trusted publishing.** Add `prisma-studio-next` in npm as a trusted
   publisher for this GitHub repository and the `publish` workflow. The workflow does not use
   `NPM_TOKEN`.

3. **Keep `repository.url` accurate.** npm validates `package.json` metadata against the
   GitHub Actions provenance bundle during trusted publishing, so `repository.url` must match
   the repository the workflow runs in exactly, or the publish is rejected. It is currently
   `https://github.com/safdar-azeem/prisma-studio-next`.

The workflow publishes with `--access public`. `--provenance` additionally requires this
repository to be public.

## Path 1: Changesets Release PR

Use this path for normal releases.

1. Add a changeset in your feature PR with `pnpm changeset`.
2. Merge the feature PR into `main`.
3. The `version packages` workflow opens or updates a release PR with `package.json` and `CHANGELOG.md` changes.
4. Review and merge that release PR into `main`.
5. The `publish` workflow publishes the new version to npm and creates or updates the GitHub release using the matching `CHANGELOG.md` section.

## Path 2: Manual Publish From Actions

Use this path when `main` already contains the version you want to publish and you want to publish it on demand.

1. Update `package.json` on `main` to the exact version you want to publish.
2. Update `CHANGELOG.md` on `main` if you want GitHub release notes for that version.
3. Open `Repository > Actions > publish`.
4. Run the workflow on `main` and enter the exact version.

The workflow checks that the requested version matches `package.json` on `main` and that npm does not already have that version. If `CHANGELOG.md` contains `## <version>`, that section becomes the GitHub release notes. If it does not, the publish still succeeds and the GitHub release is created with empty notes.

## Path 3: Local Publish

Use this only when you need to publish from a workstation rather than CI.

```bash
pnpm publish
```

`publishConfig.access` is already `public`, so no flag is needed.

Do **not** add `--provenance` locally. Provenance is generated from CI identity, so outside a
supported CI provider npm fails immediately with:

```text
npm error EUSAGE
npm error Automatic provenance generation not supported for provider: null
```

That failure happens before npm contacts the registry, so it tells you nothing about whether
the package is publishable. Provenance belongs to the `publish` workflow only.

## Local Commands

- `pnpm changeset` creates a changeset file for the current work.
- `pnpm version-packages` applies pending changesets to `package.json` and `CHANGELOG.md`.
- `pnpm release:prepare` shows the publish decision the workflow would make from the current checkout.
- `pnpm check:exports` packs the package, validates the published export surface, and removes the temporary tarball.

## Rules

- Publish from `main` only.
- Do not publish a version that is not already present in `package.json` on `main`.
- Prefer the Changesets release PR path for normal releases.
- Use the manual Actions path only when you need explicit operator control over when an already-versioned commit is published.
