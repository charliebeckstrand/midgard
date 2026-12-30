# REFERENCE.md

> **Scope:** the hub for the `ui` package surface.
> The per-category inventories live as curated, quick-glance docs under [`docs/`](docs).
> This file maps to them and keeps the cross-cutting architecture that no single category owns: the server/client boundary, and how to compose a new component.
> Authoring conventions live in [`../../CONVENTIONS.md`](../../CONVENTIONS.md).

## 1. Surface map

| Surface | Doc | Contents |
|---|---|---|
| Components | [`docs/COMPONENTS.md`](docs/COMPONENTS.md) | Every component, grouped by domain (inputs, overlays, data display, surfaces, …). |
| Modules | [`docs/MODULES.md`](docs/MODULES.md) | `ui/modules/*`: complex, multi-part compositions that own their sub-components, hooks, and docs. |
| Structure | [`docs/STRUCTURE.md`](docs/STRUCTURE.md) | `ui/structure/*`. Box, columns, container, divider, flex, spacer, split, and stack are the static units that arrange or separate other elements. |
| Layouts | [`docs/LAYOUTS.md`](docs/LAYOUTS.md) | `ui/layouts`: page scaffolds and app shells (auth, stacked, dashboard, sidebar). |
| Hooks | [`docs/HOOKS.md`](docs/HOOKS.md) | `ui/hooks`: state, keybindings, hover, announcements, measurement, and scroll regions. It also indexes the internal hooks of `ui`. |
| Primitives | [`docs/PRIMITIVES.md`](docs/PRIMITIVES.md) | `ui/primitives/*`: the primitives that an app can use, such as polymorphism, the link, intl, and the touch target. The floating and overlay shells and most context cascades are internal, with no entry point. |
| Providers | [`docs/PROVIDERS.md`](docs/PROVIDERS.md) | `ui/providers/*`: appearance, density, glass, headless, locale, and the app-root `UIProvider`. |
| Recipes | [`docs/RECIPES.md`](docs/RECIPES.md) | The design layer (Kiso tokens → Kumi groups → Kata), plus the recipe engine. |
| Server | [`docs/SERVER.md`](docs/SERVER.md) | `ui/server`: functions that run on a server and render no React, such as the marks of the stored settings on the root element. |
| Core | [`docs/CORE.md`](docs/CORE.md) | `ui/core`: `cn`, `createContext`, `announce`, and friends. |
| Utilities | [`docs/UTILITIES.md`](docs/UTILITIES.md) | Internal pure helpers (numeric, color contrast, caret, layer stack, keyboard navigation). |
| Plot | [`docs/PLOT.md`](docs/PLOT.md) | Internal parts that the chart and the map share: the legend, the readout card, the press, the palette, and the plot box. |

### Order of the layers

The layers import in one direction, from the bottom up:

1. `core`, `utilities`, and `types`.
   They read each other and nothing above them.
2. `hooks` and `primitives`.
   A hook can read the context of a primitive, and a primitive can read a hook and the `kata` of `recipes`.
3. `structure`, `recipes`, `components`, `providers`, `layouts`, and `modules`.
   `plot` is in this tier, below `modules`: it reads `components` and the `kata` of `recipes`, and only `modules` reads it.

The `noRestrictedImports` overrides in [`biome.json`](../../biome.json) hold the direction: an import from a layer above fails the lint.
[`import-cycle-boundary.test.ts`](src/__tests__/boundary/import-cycle-boundary.test.ts) holds the files: no cycle of runtime imports in the shipped source.

Per-symbol behavior, props, and defaults live in each symbol's TSDoc.
The docs site (`pnpm --filter ui dev`) renders them beside live examples through the [docs plugin](src/docs/plugin).
Keep these docs current per [`../../CONVENTIONS.md`](../../CONVENTIONS.md) §12.

## 2. Server and client boundaries

The library splits into two tiers.
**Static components** carry no `'use client'` directive and read no context, so they render in React Server Components.
Their size and spacing come from explicit props, or from the nearest density scope through CSS.
**Client components** keep `'use client'` in their own file (per [CONVENTIONS.md](../../CONVENTIONS.md) §2.2) and can read context freely.

The boundary rule: ambient styling state crosses the server/client boundary through the DOM, never through React context.
Context cannot reach a server-rendered child passed through a client parent; data attributes and CSS can.

One unit has a server variant of its own.
`ui/code/server` gives `CodeBlockServer`, a React Server Component with the props of `CodeBlock`, which writes the highlighted markup on the server.
It has its own entry, so a client import of `ui/code` does not reach the highlighter of the server.

### Projections

A host styles its descendants through recipe projections: data attributes and CSS selectors.

- Hosts size their slot indicators with recipe projections.
  Button, Sidebar, Nav, and the menu and option rows use the stepped `shaku.icon.slot.base`, and CommandPalette uses the fixed `shaku.icon.slot.md`.
  In the rows of a menu, an option, a tab, and CommandPalette, `shaku.swatch.slot` gives a box or dot `Swatch` the box of an icon.
  A row writes no margin on such a swatch.
  A fixed projection owns its slot; an explicit `size` on a slot icon or spinner does not override it.
  A control slot has no projection, because it is a density scope (see Density).
  Badge is a density host.
  Icon and Loading follow the same scope, so they take the step of the badge.
  An explicit `size` on them wins.
  Badge projects `shaku.icon.slot.base` only for a bare icon element with no size of its own.
- AvatarGroup projects descendant avatar and status-dot sizes.
  Table projects outline and stripes onto descendant cells; DescriptionList projects its variant and orientation layout onto its `dt`/`dd` children.
  Direct-child and exact-depth selectors keep nested instances independent.

### Density

Density crosses the boundary as a `data-density` attribute.
An element with the attribute is a density scope, and an element takes the step of its nearest scope, itself included.
A static host opens a scope through its `density` prop, but it reads no context (`useDensityStep`).
[`src/core/density/README.md`](src/core/density/README.md) gives the root marks, the stepped utilities, the control slot, and the step in JS.

### Skeletons and links

A caller composes loading UI explicitly from the `<Name>Skeleton` variants ([CONVENTIONS.md](../../CONVENTIONS.md) §3.7); the variants are themselves static.
A skeleton follows density as its component does.
With no `size`, it takes the step of its nearest scope through stepped classes, and an explicit `size` writes `data-density`.
The skeleton of an inline component (Badge, Avatar) is an inline-block `<span>`, from the `inline` key of its recipe.
Thus it can sit in a line of text.

A skeleton takes its fill from the DOM, as it takes its density.
The `data-skeleton` attribute of a placeholder or of its nearest marked ancestor selects the fill: `solid` or `aurora`.
The `variant` prop of Placeholder and the `skeleton` prop of Reveal write the attribute.
A Suspense fallback or a `loading.tsx` writes it on its own region.
`ui/tailwind.css` holds the rainbow fill.
Its ring turns in place of the pulse, and stops under reduced motion.

Static leaves that link route through `PolymorphicStatic`: `href` renders a plain anchor, `render={<Link />}` composes the app router link per call site.
Client components keep `Polymorphic`, which resolves the `<UIProvider>`-registered link from context.

### Gate and exceptions

`static-component-boundary.test.ts` holds the contract.
It starts from each source file whose TSDoc declares a static leaf with the words `Static leaf`, each layout file, each structure unit, and each skeleton.
A new static leaf writes `@remarks Static leaf: renders in React Server Components.` in its TSDoc.
The client scope of a layout (`context.ts` and `<layout>-scope.tsx`) is not a layout file.
It walks their runtime imports, and stops at each `'use client'` file.
Each file that it reaches must have no directive, no hook call, and no ambient import.
Thus a transitive client pull fails the test, not only the `next build` of an app.
`component-boundary.test.ts` holds the other side.
Each `.tsx` file of the library that calls a hook carries `'use client'`, so that a server module that imports it first does not crash.
The `require-client-directive-in-hooks` Biome plugin holds the directive at the top of each module under `hooks/`, except the barrels.

Two cascades still cross the boundary through context, `locale` and `glass`.
A format cannot move to CSS, so `locale` stays in context.
The messages of ui ride the `locale` cascade: `LocaleProvider` gives the intl of its locale, and a client control reads it through `useIntl` in `primitives/intl`.
An app or a package reads the same intl through `ui/primitives/intl`, and gives the translations of its own messages to `LocaleProvider` as `catalogs`.
It extracts its catalog with `extractCatalog` from `ui/scripts/intl/catalog`.
A static leaf reads no context.
It renders `IntlMessage` for its text, as `Loading` does.
For an icon, it renders `Glyph` from `primitives/glyph`, which is also a static leaf.
Its client part reads the `icons` of `UIProvider`, as `BreadcrumbSeparator` shows.
For a translated attribute, it renders a client part, as `Breadcrumb` does for the name of its `<nav>`.
Each reader of `glass` is a client component, so the static tier does not need it.

## 3. Composing a new component

```
packages/ui/src/components/<name>/
  Component             <name>.tsx
  Sub-components        <name>-<part>.tsx
  Slot parts            slots.ts (.tsx only if it exports JSX)
  Hooks                 use-<name>-<hook>.ts
  React context         context.ts (.tsx only if it exports JSX)
  Prop/data types       types.ts
  Recipe config         variants.ts
  Barrel                index.ts (re-exports only)
```

When the folder name is plural, the singular stem prefixes its sub-files (`tabs/` → `tab.tsx`, `tab-list.tsx`).
A namespace directory that ships only a family of parts has no `<name>.tsx` main; its barrel re-exports the parts directly (`progress`, `resizable`, `status`).
`component-filename-boundary.test.ts` pins both shapes, the bare-file allowlist, and the filename-matches-export rule.

Add a page under `src/docs/pages/components/<name>/`: a `page.ts`, a `playground.tsx`, and a file for each example.
Add a test under `src/__tests__/components/` that renders through `renderUI()` and asserts on `data-slot`.
`page-coverage-boundary.test.ts` fails a component, a structure unit, a module, or a provider with no page.
The smoke test (`page-smoke.tsx`) renders each page and each tab.
It fails on a throw, a console error or warning, or an axe violation.
It also fails on an id that two elements have, and on a state that shows no example.
`check-types` type-checks each example of a page (`src/docs/tsconfig.json`).
An example sets no width on the component that it shows, because the box of its frame sets that width.
`demo-width-boundary.test.ts` records each permitted width.
A `page.ts` holds data and no React: the files of the features in order, and the options of a frame (`src/docs/plugin/page-source.ts`).
The docs plugin makes the page from that data, the files of the folder, and the API data (`src/docs/plugin/page-model.ts`).
A `playground.tsx` is a plain example with no code for the docs, and "Show code" shows it.
A literal in the file is the start of its field: `<Heading level={2}>` starts the field at 2.
A playground that reads a value in two places takes it as a parameter, such as `{ ratio = '1/1' }`.
The plugin shows Disabled and Read-only on the playground when the component takes the prop, so these two states need no file and no line.
A page lists `animated` to show a component with `animate`.
A page does not build when it leaves out an example, or the `controlled.tsx` of a component with a controlled state.
On the first load, the examples of a page hydrate one at a time (`example-island.tsx`).
An example shows one case, and holds no control whose only job is to drive the demo ([CONVENTIONS.md](../../CONVENTIONS.md) §13.15).
An example with `remount: 'reset'` or `remount: 'replay'` in `page.ts` has Reset or Replay in a header line over the instance.
An example that the reader drives takes the value as a prop, and its `controls` in `page.ts` show in the same header line.
`demo-remount-boundary.test.ts` holds that rule.
A page lists its examples in the order of [CONVENTIONS.md](../../CONVENTIONS.md) §13.14, and `demo-order-boundary.test.ts` holds that order.
Write the text of a page per [CONVENTIONS.md](../../CONVENTIONS.md) §13.
Document the new public exports and add the component to [`docs/COMPONENTS.md`](docs/COMPONENTS.md) in the same change ([CONVENTIONS.md](../../CONVENTIONS.md) §12).

## 4. Commands

This table gives each script of `ui`.
Run a script in `packages/ui` as `pnpm <script>`, or at the root as `pnpm -F ui <script>`.
The root commands, such as the build of each package and `pnpm check`, are in the root [README.md](../../README.md) §2.

| Goal | Command |
|---|---|
| The tests of the unit that you edit ([`workflow`](../../.claude/skills/workflow/SKILL.md) §1.2) | `pnpm test <path>` |
| The jsdom and node projects: `unit`, `docs`, `pure`, `boundary`, `integration`, and `geometry` | `pnpm test` |
| The projects of `pnpm test` and the `workspace` project, in watch mode | `pnpm test:watch` |
| The gate tasks of `ui`. `test:changed` runs the tests that the branch reaches and the React Compiler skip gate, and `test:boundary` runs the `boundary` project. `pnpm check` runs them, so do not run them yourself ([`workflow`](../../.claude/skills/workflow/SKILL.md) §1.3) | `pnpm test:changed` / `pnpm test:boundary` |
| Each test that one file reaches. Do not run it yourself ([`workflow`](../../.claude/skills/workflow/SKILL.md) §1.3) | `pnpm test:related <file>` |
| The tests that read the CI workflows | `pnpm test:workspace` |
| Layout, computed style, or color, in Chromium ([CONVENTIONS.md](../../CONVENTIONS.md) §10.5) | `pnpm test:browser` |
| Geometry: layout boxes, and pure calculations on coordinates, boxes, and shapes, in Node and in Chromium, with the coarse-pointer tests ([CONVENTIONS.md](../../CONVENTIONS.md) §10.5) | `pnpm test:geometry` |
| A coarse pointer, in Chromium with a touch screen | `pnpm test:coarse` |
| Forced colors, in Chromium with the light and the dark forced palette | `pnpm test:forced` |
| Reduced motion, in Chromium with a page that asks for it | `pnpm test:reduced-motion` |
| Density in Firefox and WebKit. Playwright must have both browsers | `ALL_ENGINES=1 pnpm test:browser --project density-firefox --project density-webkit` |
| A press that opens an overlay, in Firefox and WebKit | `ALL_ENGINES=1 pnpm test:browser --project press-firefox --project press-webkit` |
| Wysiwyg in WebKit | `ALL_ENGINES=1 pnpm test:browser --project wysiwyg-webkit --project wysiwyg-floating-ui-webkit --project wysiwyg-floating-motion-webkit` |
| The position of a floating panel during its exit, in WebKit | `ALL_ENGINES=1 pnpm test:browser --project floating-exit-webkit` |
| The first paint of a chat transcript, in Firefox and WebKit | `ALL_ENGINES=1 pnpm test:browser --project first-paint-firefox --project first-paint-webkit` |
| A layout that WebKit computes apart from Chromium, such as a line wrap, in WebKit | `ALL_ENGINES=1 pnpm test:browser --project layout-webkit` |
| The suite of the docs build (`src/__tests__/docs-build/`). It reads the output of `docs:build`, so run the build first | `pnpm test:docs-build` |
| Code under the React Compiler ([CONVENTIONS.md](../../CONVENTIONS.md) §10.7) | `pnpm test:compiler` |
| The accessibility tests in `src/__tests__/a11y` | `pnpm test:a11y` |
| Coverage of the jsdom suite and of the browser suite, as one report in `coverage/` | `pnpm test:coverage` |
| Merge the coverage reports under `coverage/` into one Cobertura report: the jsdom and the browser report, or the report of each shard on CI | `pnpm coverage:merge` |
| Benchmarks | `pnpm bench` / `pnpm bench:browser` |
| Benchmarks, one sample each, to check that they run. CI runs them | `pnpm bench:smoke` / `pnpm bench:browser:smoke` |
| The type check of `ui` and of the examples of the docs pages (`src/docs/tsconfig.json`). `pnpm check` runs it | `pnpm check-types` |
| The docs app, in dev mode | `pnpm dev` |
| The build of the docs app, which prerenders each page. A check of the first paint or of hydration runs on the build | `pnpm docs:build` |
| Serve the docs build, as production does | `pnpm docs:preview` |
| The server of the docs build and its page renderer as JavaScript files, for the image of `Dockerfile.docs` | `pnpm docs:build-server` |
| Load time of the docs app | `pnpm docs:bench` |
| Compare the computed style of two docs builds | `pnpm docs:parity` |
| Screenshots of pages of the docs app, and a pixel compare of two sets, for the browser check of a UI change ([`inspect`](../../.claude/skills/inspect/SKILL.md) skill). `docs-port-boundary.test.ts` holds the port of `docs:shoot` equal to the port of `dev` and `docs:preview` | `pnpm docs:shoot` / `pnpm docs:compare` |
| The font files and `src/fonts/fonts.css`, after a change to a source font in `fonts/` or to `scripts/fonts/build.ts`. `fonts-boundary.test.ts` fails when they do not agree | `pnpm fonts` |
| The English catalog of ui, after a change to a message. `intl-catalog-boundary.test.ts` fails when the catalog is stale | `pnpm intl` |
| The comments of the source that break the sentence cap ([STE.md](../../STE.md) rule 6) | `pnpm ste:report` |

To debug a page of the docs, open it with `?debug`.
Eruda then shows a console in the page on a phone.
The console shows each script call that scrolls or moves the focus, and each change of the viewport heights.
Each example lists the calls of its callbacks under the demo (Actions), and a Controlled example shows its Actions with no flag too.
A link in the docs keeps the flag, and a load with no flag has no tools.

`pnpm check` is one Turbo run of the tasks of the gate.
They are Biome and Knip (the root tasks `lint` and `knip`), and the type check, `test:changed`, `test:boundary`, and `test:workspace` of each package.
It runs a task when the branch changes a file in the `inputs` of that task or of a task that it depends on (`turbo --affected`).
The `affectedUsingTaskInputs` flag of the root `turbo.json` sets this rule.
The `inputs` of Biome and Knip are each file except the Markdown files, so a change to Markdown alone does not run them.
Each Biome run of the gate gives `--error-on-warnings`, so a warning fails it as an error does (`biome-warning-gate-boundary.test.ts`).
Turbo caches each task on the machine, with no remote cache, so a second run with no edit replays the results.
Turbo runs at most two tasks at a time (`--concurrency=2`).
Each Vitest task uses a worker for each core.
Thus more test tasks at a time make each test slower, but not the gate faster.
A task shows its logs only when it fails.

For a property test, import `fc` from `@fast-check/vitest` and `test` from `src/__tests__/helpers/property.ts`.
Use the command after `Replay this run` to repeat the generated examples.
For one file, use the same `VITEST_SEED` with the file path from the package root.
For example, run `VITEST_SEED=5808 pnpm -F ui test src/__tests__/core/fold-text.test.ts` from the repository root.
The seed in the name of the property belongs to fast-check.
The helper uses the run seed, the file path, the suite and the property name to set the seed of each property.
A seed in the options of `test.prop` takes precedence.

The git hooks are in `lefthook.yml`.
The pre-push hook runs `pnpm check`, and the commit-msg hook runs commitlint.
The pre-commit hook corrects the format of each staged file with `biome check --write`, and `stage_fixed` stages the changes again (`pre-commit-format-boundary.test.ts`).
A session in a project thread runs no hook of `.claude/settings.json`, so this hook formats its edits.
It also stops a commit that adds a conflict marker, because Biome reads no Markdown.

In a cloud session, `.claude/hooks/session-start.sh` repairs the toolchain, and it starts no background job.
A warmup of the caches used about as much memory as the gate, so a push during the warmup ran out of memory (`session-start-warmup-boundary.test.ts`).

[`scripts/README.md`](scripts/README.md) gives the script files under `scripts/` and the rule that keeps them runnable.
[`.github/workflows/README.md`](../../.github/workflows/README.md) gives each CI job, what a merge requires, and the behaviors of GitHub Actions that surprise.

## 5. Where to look

| Goal | Path |
|---|---|
| Components | `packages/ui/src/components/<name>/*` |
| Modules | `packages/ui/src/modules/<name>/*` |
| Component examples | `packages/ui/src/docs/pages/*` |
| Docs plugin | [`src/docs/plugin`](src/docs/plugin) |
| Recipe system | [`src/recipes/README.md`](src/recipes/README.md) |
| Curated surface docs | [`docs/`](docs) |
| Point-in-time audits | [`docs/audits/`](docs/audits) |

---

**See also:** [README.md](README.md), [`docs/`](docs), [`src/recipes/README.md`](src/recipes/README.md).
