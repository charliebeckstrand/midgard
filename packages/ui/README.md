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

[`REFERENCE.md`](REFERENCE.md) §4 gives each script of `ui`.
The docs site runs with `pnpm --filter ui dev`.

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
| `src/core/` | The `ui/core` exports, such as `cn()`, and the internal helpers of the bottom layer, such as the recipe engine (`core/recipe`) and the density utilities. |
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
