# ui

Headless components, primitives, hooks, providers, and a layered recipe system.

## 0. Prerequisites

- React 19
- Tailwind v4

## 1. Quick start

Consumers import per-component:

```ts
import { Button } from 'ui/button'
import { Dialog } from 'ui/dialog'
```

No root barrel; the `exports` map exposes each component path.

## 2. Commands

| Goal | Command |
|---|---|
| Docs site (dev) | `pnpm --filter ui dev` |
| Docs site (build) | `pnpm --filter ui docs:build` |
| Docs site (serve the build) | `pnpm --filter ui docs:preview` |
| Font files from the source fonts in `fonts/` | `pnpm --filter ui fonts` |
| Tests | `pnpm --filter ui test` |
| Tests of one unit | `pnpm --filter ui test <path>` |
| Tests that a file or the branch reaches | `pnpm --filter ui test:related <file>` / `pnpm --filter ui test:changed` |
| Tests that read the source by path | `pnpm --filter ui test:boundary` |
| Tests of geometry, in Node and in Chromium (with the coarse-pointer tests) | `pnpm --filter ui test:geometry` |
| Tests of a coarse pointer, in Chromium with a touch screen | `pnpm --filter ui test:coarse` |
| Tests of forced colors, in Chromium with the light and the dark forced palette | `pnpm --filter ui test:forced` |
| Tests of reduced motion, in Chromium with a page that asks for it | `pnpm --filter ui test:reduced-motion` |
| Tests of density in Firefox and WebKit (Playwright must have both) | `ALL_ENGINES=1 pnpm --filter ui test:browser --project density-firefox --project density-webkit` |
| Tests of a press that opens an overlay, in Firefox and WebKit | `ALL_ENGINES=1 pnpm --filter ui test:browser --project press-firefox --project press-webkit` |
| Tests of Wysiwyg in WebKit | `ALL_ENGINES=1 pnpm --filter ui test:browser --project wysiwyg-webkit --project wysiwyg-floating-ui-webkit --project wysiwyg-floating-motion-webkit` |
| Tests with the React Compiler on | `pnpm --filter ui test:compiler` |
| Tests that read the CI workflows | `pnpm --filter ui test:workspace` |
| Benchmarks | `pnpm --filter ui bench` |
| Benchmarks, one sample each, to check that they run (CI runs it) | `pnpm --filter ui bench:smoke` / `pnpm --filter ui bench:browser:smoke` |
| Typecheck | `pnpm --filter ui check-types` |

## 3. Layout

| Path | Contents |
|---|---|
| `src/components/<name>/` | Components, one directory per unit. |
| `src/primitives/<name>/` | Composable building blocks. |
| `src/modules/<name>/` | Multi-part compositions that own their sub-components, hooks, and docs. |
| `src/structure/<name>/` | Static units that arrange other elements. |
| `src/hooks/` | Shared hooks. |
| `src/providers/<name>/` | Context providers. |
| `src/server/` | Functions that run on a server and render no React (`ui/server`). |
| `src/core/` | Recipe engine, `cn()`, density, and the other `ui/core` exports. |
| `src/recipes/` | Layered variant system. |
| `src/layouts/` | Page scaffolds and app shells. |
| `src/utilities/` | Package-internal pure helpers. |
| `src/types/` | Package-internal shared types. |
| `src/fonts/` | The generated font files and `fonts.css`. |
| `src/__tests__/` | Component, primitive, and boundary tests. |
| `src/__benchmarks__/` | Benchmarks. |
| `src/docs/` | The docs site: a React Router app whose build prerenders each page. The dev server does not prerender, so a check of the first paint or of hydration runs on `docs:build` and `docs:preview`. `pages/` holds the examples, and `plugin/` gives the API data, the page list, and the highlighted code. |

## 4. Further reading

- [`REFERENCE.md`](REFERENCE.md): the package hub, with the surface map, the server/client boundary, and how to compose a new component.
- [`docs/`](docs): curated, quick-glance surface indices (components, modules, structure, layouts, hooks, primitives, providers, server, recipes, core, utilities), audits, and plans.
- [`src/recipes/README.md`](src/recipes/README.md): recipe-layer architecture.

---

**See also:** [`../../README.md`](../../README.md), [`../../CONVENTIONS.md`](../../CONVENTIONS.md), [REFERENCE.md](REFERENCE.md).
