---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,plot,primitives,providers,recipes,server,structure,utilities}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
---

## 3. Components

The clauses for the source of `ui` only are in [`ui.md`](ui.md).

3.1 Compose from the design system (`ui`).

3.2 An app-local component (`apps/<app>/src/components/<name>/`) holds feature logic.
A presentational component with no app logic belongs in `ui`, and a component with app logic that two apps need belongs in `shared`.

3.4 Named exports only, and each file's export matches its filename (`noDefaultExport`, `hook-file-boundary.test.ts`).

3.5 The barrel is the public surface.
External consumers import the directory, never its internal files (§9).
Inside `ui`, a unit imports from another unit by the rule of §9.3.
A hook lives in a `use-*` file or a `context` file, and an app query hook lives in a `<feature>-queries.ts` file (§6.4).
`no-deep-main-file-import`, `import-home-boundary.test.ts`, `hook-file-boundary.test.ts`, and `app-hook-file-boundary.test.ts` hold the rules.

3.7 Skeleton state is explicit.
A skeleton-aware component exports `<Name>Skeleton` variants from its barrel, built with `createSkeleton` where one axis gives the silhouette.
A skeleton is a static, `aria-hidden` leaf that mirrors the explicit props of the real component.
Swap a skeleton for the real component with `Reveal`, not a conditional render.
An inline leaf, a one-line control, an overlay, a container, and a data view with no fixed silhouette have no skeleton.
A Suspense fallback or a `loading.tsx` outside a `Reveal` sets `aria-busy` on a region of its own.

3.12 A unit has one API.
Do not add a prop or a key that lets a consumer go around it.
An app does not select the internal `data-slot` anchors of a unit (`no-ui-anchor-selector`, `no-ui-anchor-selector-css`).
When no prop gives the result, add a prop to the unit.
A unit is correct with no setup that each app must add, so fix a defect in `ui` or in its dependency.
Do not add a flag or an opt-out for a case that one rule of the unit can cover.

3.13 The first paint is the final layout.
Hydration does not move, resize, or scroll what the server markup painted, and no script runs before the paint to make this true.
The one exception is `ScrollRestoration` of `shared`, because the server does not know the scroll and WebKit restores it after the paint.
Use CSS first, and give a value that the server cannot know a placeholder of the same size.
A value that only the browser can read waits on `useHydrated` (§3.10).
A stored setting of the reader reaches the root element through the server (`rootMarks`, §3.10), not through a script.
The TSDoc of `rootMarks` and of `AppProviders` gives the mechanism.

3.14 A failure state of a unit shows a short message in muted text, such as "Couldn't load this PDF".
The message uses the words of the reader.
It shows no status code, no exception name, and no hint to fix the network.

3.15 In an app and in `shared`, a panel closes with the X of its header (`closable`).
A panel with no actions takes `footer={false}`.
A form with a Cancel button keeps it beside the submit button, and its header can leave out the X.
