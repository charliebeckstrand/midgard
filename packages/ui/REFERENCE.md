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
| Utilities | [`docs/UTILITIES.md`](docs/UTILITIES.md) | Internal pure helpers (numeric, color contrast, caret, dismiss-layers, keyboard navigation). |

### Order of the layers

The layers import in one direction, from the bottom up:

1. `core`, `utilities`, and `types`.
   They read each other and nothing above them.
2. `hooks` and `primitives`.
   A hook can read the context of a primitive, and a primitive can read a hook and the `kata` of `recipes`.
3. `structure`, `recipes`, `components`, `providers`, `layouts`, and `modules`.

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

### Projections

A host styles its descendants through recipe projections: data attributes and CSS selectors.

- Hosts size their slot indicators with recipe projections.
  Button, Sidebar, Nav, and the menu and option rows use the stepped `shaku.icon.slot.base`, and CommandPalette uses the fixed `shaku.icon.slot.md`.
  A fixed projection owns its slot; an explicit `size` on a slot icon or spinner does not override it.
  A control slot has no projection, because it is a density scope (see Density).
  Badge is a density host.
  Icon and LoadingSpinner follow the same scope, so they take the step of the badge.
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
The `data-skeleton` attribute of a placeholder or of its nearest marked ancestor selects the fill: `solid` or `halo`.
The `variant` prop of Placeholder and the `skeleton` prop of Reveal write the attribute.
A Suspense fallback or a `loading.tsx` writes it on its own region.
`ui/tailwind.css` holds the rainbow fill.
Its ring turns in place of the pulse, and stops under reduced motion.

Static leaves that link route through `PolymorphicStatic`: `href` renders a plain anchor, `render={<Link />}` composes the app router link per call site.
Client components keep `Polymorphic`, which resolves the `<UIProvider>`-registered link from context.

### Gate and exceptions

`static-component-boundary.test.ts` holds the contract.
It starts from each listed source file (the list is in that test), each structure unit, and each skeleton.
It walks their runtime imports, and stops at each `'use client'` file.
Each file that it reaches must have no directive, no hook call, and no ambient import.
Thus a transitive client pull fails the test, not only the `next build` of an app.
`component-boundary.test.ts` holds the other side.
Each `.tsx` file of the library that calls a hook carries `'use client'`, so that a server module that imports it first does not crash.

Two cascades still cross the boundary through context, `locale` and `glass`.
A format cannot move to CSS, so `locale` stays in context.
The messages of ui ride the `locale` cascade: `LocaleProvider` gives the intl of its locale, and a client control reads it through `useIntl` in `primitives/intl`.
An app or a package reads the same intl through `ui/primitives/intl`, and gives the translations of its own messages to `LocaleProvider` as `catalogs`.
It extracts its catalog with `extractCatalog` from `ui/scripts/intl/catalog`.
A static leaf reads no context.
It renders `IntlMessage` for its text, as `LoadingSpinner` does.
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

Enforced by boundary tests (`packages/ui/src/__tests__/boundary/`).
Add a page under `src/docs/pages/components/<name>/` and a test that renders via `renderUI()` and asserts on `data-slot`.
`page-coverage-boundary.test.ts` fails a component, a structure unit, a module, or a provider with no page.
The smoke test (`page-smoke.tsx`) renders each page and each tab.
It fails on a throw, a console error or warning, or an axe violation.
It also fails on an id that two elements have, and on a state that shows no example.
`check-types` type-checks each example of a page (`src/docs/tsconfig.json`).
A page sets no width on the component that it shows, because the `Example` box sets that width.
`demo-width-boundary.test.ts` records each permitted width.
A page shows its playground in `ExamplePlayground`, its Controlled example in `ExampleControlled`, and each other example in `Example`, from the docs kit (`src/docs/kit/example/`).
It shows Disabled, Read-only, and Animated in `ExampleState`.
`ExampleState` renders the playground with one prop set, so a state needs no example file of its own.
An example shows one case, and holds no control whose only job is to drive the demo ([CONVENTIONS.md](../../CONVENTIONS.md) §13.15).
A frame with `remount="reset"` or `remount="replay"` gives Reset or Replay in a header line over the instance.
An example that the reader drives takes the value as a prop, and `Example` gives its `controls` in the same header line.
`demo-remount-boundary.test.ts` holds that rule.
A page lists its examples in the order of [CONVENTIONS.md](../../CONVENTIONS.md) §13.14, and `demo-order-boundary.test.ts` holds that order.
Write the text of a page per [CONVENTIONS.md](../../CONVENTIONS.md) §13.
Document the new public exports and add the component to [`docs/COMPONENTS.md`](docs/COMPONENTS.md) in the same change ([CONVENTIONS.md](../../CONVENTIONS.md) §12).

## 4. Commands

| Goal | Where | Command |
|---|---|---|
| Build | root | `turbo run build` |
| Typecheck | root | `turbo run check-types` |
| Lint | root | `biome check --error-on-warnings .` |
| The pre-push gate: Biome, typecheck, the tests that the branch changes, the workspace tests, and Knip | root | `pnpm check` |
| The tests of the unit that you edit ([CLAUDE.md](../../CLAUDE.md) §3.4) | `packages/ui` | `pnpm test <path>` |
| Each test that a file reaches, or that the changes of the branch reach. `pnpm check` runs `test:changed` | `packages/ui` | `pnpm test:related <file>` / `pnpm test:changed` |
| The tests that read the source by path (`boundary`). `pnpm check` runs `test:boundary` | `packages/ui` | `pnpm test:boundary` |
| Layout, computed style, or color ([CONVENTIONS.md](../../CONVENTIONS.md) §10.5) | `packages/ui` | `pnpm test:browser` |
| Geometry: layout boxes and pure calculations on coordinates, boxes, and shapes ([CONVENTIONS.md](../../CONVENTIONS.md) §10.5) | `packages/ui` | `pnpm test:geometry` |
| Code under the React Compiler ([CONVENTIONS.md](../../CONVENTIONS.md) §10.7) | `packages/ui` | `pnpm test:compiler` |
| The CI workflows | `packages/ui` | `pnpm test:workspace` |
| The accessibility tests in `src/__tests__/a11y` | `packages/ui` | `pnpm test:a11y` |
| Coverage of the jsdom suite and of the browser suite, as one report in `coverage/` | `packages/ui` | `pnpm test:coverage` |
| Benchmarks | `packages/ui` | `pnpm bench` / `pnpm bench:browser` |
| The font files and `src/fonts/fonts.css`, after a change to a source font in `fonts/` or to `scripts/fonts/build.ts` (`fonts-boundary.test.ts` fails when they do not agree) | `packages/ui` | `pnpm fonts` |
| The English catalogs of ui and of the docs app, after a change to a message. `intl-catalog-boundary.test.ts` fails when the catalog of ui is stale | `packages/ui` | `pnpm intl` |
| Load time of the docs app | `packages/ui` | `pnpm docs:bench` |
| Screenshots of pages of the docs app, and a pixel compare of two sets, for the browser check of a UI change ([`attest`](../../.claude/skills/attest/SKILL.md) skill) | `packages/ui` | `pnpm docs:shoot` / `pnpm docs:compare` |
| Dev (docs site) | `packages/ui` | `pnpm dev` |
| Debug a page of the docs. Eruda shows a console in the page on a phone. The console shows each script call that scrolls or moves the focus, and each change of the viewport heights. Each example lists the calls of its callbacks under the demo (Actions). A Controlled example shows its Actions with no flag too. A link in the docs keeps the flag. A load with no flag has no tools | the docs site | Open the page with `?debug` |

`test:changed` also runs the React Compiler skip gate on the modules that the branch changes.
`pnpm check` runs the whole `boundary` project as the `test:boundary` task.
`pnpm check` runs a task when the branch changes a file in the `inputs` of that task.
It also runs each task that depends on such a task, as the type check of an app depends on `ui`.
The `affectedUsingTaskInputs` flag of the root `turbo.json` sets this rule for `turbo --affected`.
Thus a change to a workflow alone runs `test:workspace`, because its `inputs` hold the workflows.
Of the tasks of the gate, only `test:boundary` of `ui` and `test:workspace` of `shared` read Markdown.
The `inputs` of each other task, and of each `build`, leave out the Markdown files.
Thus a change to Markdown alone runs only those two tasks and the builds that they need.
Biome and Knip are the root tasks `lint` and `knip`, in the same Turbo run as the other tasks.
Their `inputs` are each file of the repository except the Markdown files, so each other change runs them on the whole repository.
Turbo caches each task of the gate, so a second run with no edit replays the results, as when you push after `pnpm check`.
`pnpm check` shows the logs of a task only when the task fails.
Thus a pass shows only the summary of the Turbo run, and a warning of Biome shows only in a failed run.
Turbo gives `AI_AGENT` and `CLAUDECODE` to each task, so Vitest finds an agent and shows only the tests that fail.
The root `vitest.shared.mts` reads the same variables.
For an agent, it removes the markup and the colors from a failed query of Testing Library in a node or jsdom suite.
The error then gives the role and the name of each element.
Turbo has no remote cache.
The hash of `test:changed` holds the merge base with `origin/main`, because the tests that Vitest selects follow the diff from that commit.
The hash also holds each `package.json` and each Vite or Vitest config of the workspace.
A change to one of them makes Vitest select each test.
Vitest also selects each test of a config when a file that the config imports changes.
Thus the root configs, `vitest.config.ts` and `vitest.compiler.config.ts`, import only the test harness.
The docs plugin loads in `vitest.docs.config.ts`, the config of the `docs` project.
Each Vitest cache key in `ci.yml` hashes exactly the files that its config imports.
`vitest-config-boundary.test.ts` holds both rules.

[`scripts/README.md`](scripts/README.md) gives the scripts of `ui` and the rule that keeps them runnable.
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
| Roadmaps | [`ROADMAP.md`](ROADMAP.md), which links the roadmap of the components and of each module |

---

**See also:** [README.md](README.md), [`docs/`](docs), [`src/recipes/README.md`](src/recipes/README.md).
