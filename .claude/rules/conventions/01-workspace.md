## 1. Workspace

1.1 Reach another workspace only through its public entry, never across package boundaries (§9).

1.2 Each Dockerfile at the repository root pins Node to the version in `.node-version`.
It pins pnpm to the `packageManager` version of the root `package.json`.
It pins `turbo` to the version in `pnpm-lock.yaml`.
The root `package.json` pins `turbo` to an exact version, not a range, so that lock file maintenance cannot move it alone.
A regex manager in `renovate.json` moves the pnpm and `turbo` pins of the Dockerfiles in the same branch as the versions that they copy.
`dockerfile-pin-boundary.test.ts` fails when a pin is not equal to the version that the repository uses.

1.3 `ui` knows nothing about its consumers.
No file of `ui` names an app or another package, or reads its source.
When `ui` needs a resource, `ui` holds it.
A check that holds a rule of `ui` on its consumers is outside `ui`.

1.4 Renovate and pnpm take a new version only when it is `minimumReleaseAge` old, and the two ages are equal (`release-age-boundary.test.ts`).
An update of `pdfjs-dist` keeps the map of the files that `PdfViewer` gives pdf.js equal to the package (`pdf-viewer-binary-data-boundary.test.ts`).
