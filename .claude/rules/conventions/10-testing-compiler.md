---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,primitives,providers,recipes,server,structure,utilities}/**"
  - "packages/ui/src/__tests__/boundary/compiler-opt-out-boundary.test.ts"
  - "packages/ui/src/__tests__/boundary/engine-handle-boundary.test.ts"
  - ".biome/plugins/{no-unused-layout-read,no-value-import-from-tanstack-table,no-whole-floating-context-dep}.grit"
  - "packages/ui/vitest*compiler*.{ts,mts}"
---

## 10. Testing: React Compiler

10.7 The `ui` tests also run with the React Compiler on (`test:compiler`, `vitest.compiler.config.ts`), and CI runs them in a job of its own.
The compiler caches a value on the identity of its inputs, so render code must not read a mutable object.
No grid module reads the TanStack table during render, because the column layout of the grid resolves the visible columns and their widths.
Only an action or an effect reads the engine handle, and [`engine-handle-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/engine-handle-boundary.test.ts) holds that rule.
The [`no-value-import-from-tanstack-table`](../../../.biome/plugins/no-value-import-from-tanstack-table.grit) Biome plugin stops a value import from TanStack outside `use-grid-table.ts` and the `engine` folder of the grid.

The dependency list of a memo names what its value reads, never an extra key to force a recompute.
When the content of a value decides, and not its identity, hold the value with `useStableValue` from `src/hooks/use-stable-value.ts`, and list the held value.
An effect also lists only what it reads.
When a change must run an effect again, make the effect use the changed value.
Give the value to the function that the effect calls, or derive the condition of the effect from it.
Another way is to compare it with the value that the last run saw.
Do not suppress the lint with a `biome-ignore`, and do not read a value for nothing (`void key`).
Force a style flush with `forceStyleFlush()` from `utilities/force-style-flush.ts`, never with a bare property read, which the compiler removes.
The [`no-unused-layout-read`](../../../.biome/plugins/no-unused-layout-read.grit) Biome plugin and [`compiler-opt-out-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/compiler-opt-out-boundary.test.ts) hold these rules in the packages and the apps.

`useFloating` gives a new `context` object on each move of the panel.
A callback that reads only members of `context` lists those members, not `context`, or each move renders its readers again.
`context.onOpenChange` keeps one identity for the mount, so a list can name it alone.
The [`no-whole-floating-context-dep`](../../../.biome/plugins/no-whole-floating-context-dep.grit) Biome plugin holds the rule in `ui`.

The `ui` package keeps its manual `useMemo` and `useCallback`.
The jsdom suite, the docs site, and an app that does not compile run `ui` with the compiler off.
There, the manual memo is the only memo.
Remove it only when each of them compiles `ui`.

10.8 The compiler skips a function that breaks one of its rules, and that function loses its memoization.
The `skips` project of `test:compiler` fails on each skip in `ui`.
`test:changed` runs the same gate on the modules that the branch changes, so the pre-push gate finds a new skip.
Fix a new skip.
If you cannot, add a function-level `'use no memo'`, give the reason in its TSDoc, and add the function to the list in [`compiler-opt-out-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/compiler-opt-out-boundary.test.ts).

Two causes are common, and each has a local fix.
When a hook gives an object that holds a ref, the compiler reads each property of that object as a ref.
Destructure the ref where you call the hook.
When a `useCallback` or a `useMemo` calls an effect event, the compiler reads the event as a dependency.
A new event comes on each render, so the list cannot name it.
Use `useStableEvent` from `src/hooks/use-stable-event.ts` there.
Its identity holds for the mount, so the list names it.

Use `useStableEvent` also for each other handler that keeps one identity for the mount and calls the newest props.
Such a handler is one that a subscription holds, or one that an effect or a memo lists.
Do not keep the newest handler in a ref that an effect writes.
A child runs its layout effects first, so it can read the handler of the last commit.
React writes the handler of a stable event before each effect of the commit.
A caller in the render phase can reach the handler through a setter that another hook passes on.
So run a conversion in the browser suite as well as under jsdom before it lands.
