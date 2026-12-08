---
paths:
  - "**/*.{ts,tsx,mts,cts}"
---

## 9. Imports

9.1 In apps, the `@/*` alias maps to the source root: `src` in `elections`, `numbers`, `places`, and `picks`, and `app` in `admin`.
Use the alias in place of a deep relative chain, that is, three or more `../` segments.

From `packages/ui`, import per-component entries (`ui/button`, `ui/dialog`) plus `ui/core`, `ui/hooks`, `ui/layouts`, `ui/modules/*`, `ui/structure/*`, `ui/primitives/*`, `ui/providers/*`, and `ui/server`.
A module or a structure unit has one path, the nested one, such as `ui/modules/form` or `ui/structure/stack`.
No root barrel.
`src/types`, `src/recipes`, `src/utilities`, and `src/plot` stay package-internal, reached by relative import; `internal-barrel-boundary.test.ts` holds `./types` off the `exports` map.

9.2 A file holds what its name says.
In `ui`, a `types.ts` file and each file in `src/types` export types only.
A constant goes to a constants file, such as `map-constants.ts`, or beside the one component that reads it.
A function goes to a helper file.
`types-file-boundary.test.ts` gates the rule.

9.3 Import a name from the file that declares it.
The one exception is a name that another unit declares in its main file or in a component file.
It comes through the barrel of that unit, because those files are the private layout of the unit.
A component file is a `.tsx` file other than `context.tsx`, or a `slots.ts` file.
The shared folders are `core`, `hooks`, `plot`, `types`, and `utilities`.
Each file in them is its own home, so no file in `ui` imports the `core` or `hooks` barrel, which are for the apps.
`plot`, `types`, and `utilities` have no barrel.
`core-home-boundary.test.ts` holds what goes in `core`, and each other shared helper goes in `utilities`.
Only a barrel re-exports, so each name has one path in.
The entry of a lazy chunk, which another file loads with `import()`, also re-exports the modules of its chunk.
`recipes/` keeps the rules of its README.
`import-home-boundary.test.ts` gates the rule.

9.4 A layer that only some uses of a unit need loads in a chunk of its own, through `import()`.
No static import from the unit reaches the layer.
Examples are the `@dnd-kit` layer, the dialogs, and the editing layer of `Grid`, and the editor of `Wysiwyg`.
[`grid-lazy-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/grid-lazy-boundary.test.ts), [`list-dnd-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/list-dnd-boundary.test.ts), and [`wysiwyg-lazy-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/wysiwyg-lazy-boundary.test.ts) walk the static module graphs.
`grid-editing-load.test.tsx` counts the loads of the editing layer.

9.5 Import a type in an `import type` statement of its own, apart from the values of the same module.
A re-export keeps the inline `type` modifier of §4.6.
Each list of names of an import or an export sorts by character code.
Thus a name that starts with a capital letter comes before a camelCase name.
Biome holds the two rules: `useImportType` with `separatedType`, and `organizeImports` with `lexicographic`.
`biome check --write` and the pre-commit hook fix each statement.
