---
paths:
  - "**/*.{ts,tsx,mts,cts}"
---

## 9. Imports

9.1 In apps, use the `@/*` alias in place of three or more `../` segments.
From `packages/ui`, import per-component entries (`ui/button`) and the nested paths of `ui/core`, `ui/hooks`, `ui/layouts`, `ui/modules/*`, `ui/structure/*`, `ui/primitives/*`, `ui/providers/*`, `ui/server`, and `ui/code/server`.
`ui/code/server` is the one entry of a component that is not its barrel.
It gives `CodeBlockServer`, so a client import of `ui/code` does not reach the highlighter of the server (`code-server-entry-boundary.test.ts`).
No root barrel, and `src/types`, `src/recipes`, `src/utilities`, and `src/plot` stay package-internal (`internal-barrel-boundary.test.ts`).

9.2 A file holds what its name says: a `types.ts` file exports types only (`types-file-boundary.test.ts`).

9.3 Import a name from the file that declares it.
The one exception is a name in the main file or a component file of another unit, which comes through the barrel of that unit.
No file in `ui` imports the `core` or `hooks` barrel, and only a barrel or a lazy chunk entry re-exports (`import-home-boundary.test.ts`, `core-home-boundary.test.ts`).

9.4 A layer that only some uses of a unit need loads in a chunk of its own, through `import()`.
No static import reaches it.
`grid-lazy-boundary.test.ts`, `list-dnd-boundary.test.ts`, and `wysiwyg-lazy-boundary.test.ts` walk the module graphs.
