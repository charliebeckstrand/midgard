---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**"
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
---

## 3. Components

The clauses for the source of `ui` only are in [`03-components-ui.md`](03-components-ui.md).

3.1 Compose from the design system (`ui`).

3.2 App-local components (`apps/<app>/src/components/<name>/`) hold feature logic (e.g. `<feature>-picker`, `<feature>-combobox`).
A presentational component with no app logic belongs in `ui`.
A component with app logic that two apps need belongs in `shared`.

3.4 Named exports only.
Each file's PascalCase / `useCamelCase` export matches its filename.
A hook has the stem of its file in its name, and `hook-file-boundary.test.ts` gives the stem rules of a unit and of a primitive.
Biome's `noDefaultExport` pins the first rule outside the Next.js route files and the tool config files.

3.5 The barrel is the public surface.
External consumers (apps, other packages) import the directory, never its internal files (§9).

Within `ui`, a unit imports from another unit by the rule of §9.3.
A component of the other unit, its props, and each other name in its main file come through its barrel.
Any other name, such as a context, a hook, a type, or a helper, comes from the file that declares it.
The `no-deep-main-file-import` Biome plugin and `import-home-boundary.test.ts` gate this.

Each unit keeps its components in its main file and its part files.
Each hook that it exports is in a `use-*` file, and a context and the hooks that read it are in `context.ts`.
The `hooks/` tree, the docs app (`src/docs`), the apps, `auth`, and `shared` also keep each hook in a `use-*` file or a `context` file.
A query hook of an app is in a `<feature>-queries.ts` file (§6.4).
`hook-file-boundary.test.ts` and `app-hook-file-boundary.test.ts` gate the hook files.

3.7 Skeleton state is explicit.
A skeleton-aware component exports `<Name>Skeleton` variants from its barrel.
`createSkeleton` builds a variant whose silhouette follows one size or base axis.
A variant whose silhouette follows another axis, such as a heading level or an item count, is written by hand.
Compose the variants where the real components will render: a Suspense fallback, `loading.tsx`, or the `fallback` of a `Reveal`.
When the client swaps a skeleton for the real component, use `Reveal`, not a conditional render.
It crossfades the two layers and holds the box, so the swap has no hard cut and no layout shift.

A skeleton variant is a static leaf ([`packages/ui/REFERENCE.md`](../../../packages/ui/REFERENCE.md) §2).
It mirrors the explicit props of the real component.
It adds no `data-slot` of its own; `placeholder` is the family anchor.
Fixed silhouette dimensions live in the `kokkaku` layer (`recipes/kiso/kokkaku/<name>.ts`), and the kata wires them in as `skeleton:`.
These kinds of unit have no skeleton:

- An inline leaf in a line of text, such as `Kbd`, `Code`, or `Link`.
- A framed control of one line, such as `Input`, `Select`, or `Combobox`, because `ControlSkeleton` holds its place.
- An overlay, such as `Dialog`, `Popover`, or `Toast`, because it is not in the first paint.
- A container, such as `Card` or `Fieldset`, because the units in it take their own skeletons.
- A data view with no fixed silhouette, such as `JsonTree`, `PivotTable`, or `Grid`.
  `table` ships `TableLoading` in place of a skeleton.

No test holds this list, so review decides the kind of a new unit.
The skeleton sweep in `sweeps/capabilities.test.tsx` holds each variant to its silhouette.

A skeleton is `aria-hidden`, so the container that swaps it owns the loading signal.
`Reveal` sets `aria-busy` on its root while it is loading, and the shared polite announcer speaks its `loadingLabel` prop.
`TableLoading` sets `aria-busy` on its body.
A Suspense fallback or a `loading.tsx` outside a `Reveal` must set `aria-busy` on a region of its own.

3.12 A unit has one API.
Do not add a prop or a key that lets a consumer go around it.
An example is a `parts` key on a recipe in place of the `slots` of a unit.
An app does not select the internal `data-slot` anchors of a unit, such as `[data-slot=map-points]`.
When no prop gives the result, add a prop to the unit.
The [`no-ui-anchor-selector`](../../../.biome/plugins/no-ui-anchor-selector.grit) Biome plugin finds such a selector in the source of the apps and `shared`, minus tests.
The [`no-ui-anchor-selector-css`](../../../.biome/plugins/no-ui-anchor-selector-css.grit) plugin finds it in their stylesheets.
A unit is correct with no helper, provider, or setup that each app must add.
Fix a defect of a unit in `ui`, or in its dependency, as the patch of `react-dom` does for the quick taps of iOS (#3692).

Do not add a flag or an opt-out for a case that one rule of the unit can cover.
Change the rule, so that each consumer gets the correct result.

3.13 The first paint is the final layout.
Hydration does not move, resize, or scroll what the server markup painted.
A component does not get a script that runs before the paint to make this true.
Use CSS first: a container query, a media query, `@supports`, or `scroll-initial-target`.
A size from the markup is also CSS.
A value that the server cannot know gets a placeholder of the same size.
The content fills it after hydration.
A value that only the browser can read waits on `useHydrated` (§3.10), so the hydration render has the markup of the server.
A function that runs on a server and renders no React is in `ui/server`.
A value that depends on the day or the clock of the reader shows a skeleton (§3.7).

The first paint also has the whole shell.
A browser paints the HTML of a page while it parses it, and the HTML can come in parts.
Thus a frame can show half a page.
In the apps, `AppProviders` puts an empty `template` mark at the end of the shell.
A `link` with `rel="expect"` and `blocking="render"` in the head names that mark.
The browser holds the first paint until it parses the mark.
A browser without support for the link paints the HTML while it parses it.
A Suspense boundary streams its content after the shell.

A setting that the reader stored is the one exception, because it changes the root element of each page.
The theme, the density, the motion, and the sidebar are such settings.
Each setting has a copy in a cookie.
The server reads the cookies and writes the marks of the settings on the root element of the HTML (`rootMarks`, §3.10).
The docs server does this, and selects the HTML of the locale in the same step.
A Next.js app cannot read a cookie in its root layout, because the read makes each route dynamic.
Thus the server of each app (`shared/server`) writes the marks on the HTML that Next.js sends.
Thus no page has a script for the paint, and a `dark` variant follows the OS while the root has no theme class.
`next dev` has no such layer, so there the settings apply at hydration.
In JS, the server render and the hydration render read the default of a stored setting.
The stored value applies in the render after hydration.
Thus a reader can put the value in the markup, and the CSS of the root marks shows the setting until then.
The Motion setting is the one exception, because Motion reads it one time, when an element mounts.
Its hydration render reads the root mark (`useReducedMotionSetting`), and no reader puts it in the markup.
A context carries the store of a setting, not its value (`ReadableStore` in `utilities/emitter.ts`), so a change renders only the readers.
The one inline script of the docs recovers a page whose module files fail to load (`StaleBuildScript`).
It must listen before a module file can fail, so it cannot load as a file.

3.14 A failure state of a unit shows a short message in muted text, such as "Couldn't load this PDF".
The reason that follows uses the words of the reader.
It does not show a status code, the name of an exception, or a hint to fix the network.
