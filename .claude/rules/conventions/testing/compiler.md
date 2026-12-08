---
paths:
  - "packages/ui/src/{components,core,hooks,layouts,modules,plot,primitives,providers,recipes,server,structure,utilities}/**"
  - "packages/ui/src/__tests__/boundary/compiler-opt-out-boundary.test.ts"
  - ".biome/plugins/{no-unused-layout-read,no-value-import-from-tanstack-table,no-whole-floating-context-dep}.grit"
  - "packages/ui/vitest*compiler*.{ts,mts}"
---

## 10. Testing: React Compiler

10.7 The `ui` tests also run with the React Compiler on (`test:compiler`).
Render code reads no mutable object, so the grid holds its column state as values (`no-value-import-from-tanstack-table`).
A dependency list names what its body reads, never an extra key to force a recompute; hold a value by content with `useStableValue`.
Force a style flush with `forceStyleFlush()`, never a bare property read (`no-unused-layout-read`, `compiler-opt-out-boundary.test.ts`).
A callback that reads members of the `useFloating` `context` lists those members, not `context` (`no-whole-floating-context-dep`).
`ui` keeps its manual `useMemo` and `useCallback`, because some consumers run it with the compiler off.

10.8 The `skips` project of `test:compiler` fails on each function that the compiler skips.
Fix a new skip, or add a function-level `'use no memo'` with its reason and list it in [`compiler-opt-out-boundary.test.ts`](../../../../packages/ui/src/__tests__/boundary/compiler-opt-out-boundary.test.ts).
When a hook gives an object that holds a ref, destructure the ref at the call.
When a memo calls an effect event, use `useStableEvent`.
A handler that keeps one identity for the mount and calls the newest props uses `useStableEvent`, not a ref that an effect writes.
