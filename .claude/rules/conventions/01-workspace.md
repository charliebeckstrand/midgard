## 1. Workspace

This file is §1 of [CONVENTIONS.md](../../../CONVENTIONS.md). Keep the number of each clause, because other files cite it.

1.1 Reach another workspace only through its public entry, never across package boundaries (§9).

1.2 Each Dockerfile at the repository root pins pnpm to the `packageManager` version of the root `package.json`. It pins `turbo` to the version in `pnpm-lock.yaml`. The root `package.json` pins `turbo` to an exact version, not a range, so that lock file maintenance cannot move it alone. A regex manager in `renovate.json` moves both Dockerfile pins in the same branch as the versions that they copy. `dockerfile-pin-boundary.test.ts` fails when a pin is not equal to the version that the repository uses.

1.3 `shared` holds the resources of the apps. `ui` does not import `shared` and does not depend on it. When `ui` needs a resource, `ui` holds it. A gate of `ui` can read the source of `shared` and of the apps, because it holds a contract of `ui` on its consumers.
