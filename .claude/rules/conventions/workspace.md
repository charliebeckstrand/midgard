## 1. Workspace

1.1 Reach another workspace only through its public entry, never across package boundaries (§9).

1.2 Each Dockerfile at the root pins Node, pnpm, and `turbo` to the versions that the repository uses (`dockerfile-pin-boundary.test.ts`).

1.3 `ui` knows nothing about its consumers.
No file of `ui` names an app or another package, or reads its source.
A check that holds a rule of `ui` on its consumers is outside `ui`.

1.4 Renovate and pnpm take a new version only when it is `minimumReleaseAge` old (`release-age-boundary.test.ts`).
An update of `pdfjs-dist` keeps the file map of `PdfViewer` equal to the package (`pdf-viewer-binary-data-boundary.test.ts`).
An update of `next` keeps the `dblclick` patch on each copy of `react-dom` that `next` bundles (`next-react-dom-dblclick-boundary.test.ts`).
