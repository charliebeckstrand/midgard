---
paths:
  - "**/__tests__/**"
  - "**/__benchmarks__/**"
  - "**/*.test.{ts,tsx}"
  - "**/vitest*.{ts,mts}"
  - ".biome/plugins/**"
---

## 10. Testing

10.1 Test locations:

| Scope | Location |
|---|---|
| App | `apps/<app>/src/__tests__/**/*.test.ts` |
| `ui` component | `packages/ui/src/__tests__/` |
| `ui` docs app | `packages/ui/src/docs/__tests__/` |
| `auth`, `shared` | `packages/<package>/src/__tests__/` |

In each test tree, a test goes in the folder of the kind of its unit, such as `hooks/` or `modules/`.
Its file name starts with the name of the unit or of its file.
A helper goes in `helpers/`, and a setup file goes in `setup/`.
A node test whose subject is source that it reads by path, and not by import, goes in `boundary/` with the `-boundary` suffix.
Such a subject is a rule over the files of a folder, or a Tailwind plugin that `tailwind.css` loads.
`vitest --changed` selects a test by its imports, so it cannot select such a test after a change to a file that the test reads.
The `test:boundary` task of the pre-push gate runs each test of the `boundary` project.

10.2 Component tests render through the library's test renderer and query by `data-slot`.
New components expose stable `data-slot` anchors and a filename-matched export.
Read one slot that must be there with `getSlot` (`helpers/slot-queries.ts`), not with `present` around a `querySelector`.
The [`no-hand-written-get-slot`](../../../.biome/plugins/no-hand-written-get-slot.grit) Biome plugin holds this rule in the `ui` tests.

10.3 A third-party async lifecycle, such as fetch, virtualization, floating-ui, or pdfjs, flakes on CI.
Do not write a test that drives the third-party lifecycle.
Test the synchronous seam: a reducer, a callback, or a typed harness.

10.4 A `test` run with a path, or a `test:related` run, that finds no test file fails.
Thus a wrong path, or a unit or a file with no test, does not pass.

10.5 A guarantee that holds for every component of a kind goes in the shared corpus (`a11y/cases`), and a sweep gate asserts it.
One new corpus entry then buys every gate.
Behavior specific to one component goes in its own test file.

An assertion that reads the DOM tree runs under jsdom: roles, attributes, events, and focus order.
An assertion that reads layout, computed style, or color runs in the browser suite (`test:browser`): contrast, target size, geometry, and focus traps.
A test that reads no DOM at all opens with `// @vitest-environment node` and runs with no window.
`node-environment-boundary.test.ts` holds the docblock and the DOM use of the file in step.

A test whose subject is geometry goes in the geometry category, which `test:geometry` runs.
A test that measures the boxes of a real layout goes in `browser/geometry/`, the `geometry` instance of the browser suite.
When the subject is a coarse pointer, the test goes in `browser/coarse/`, the `coarse` instance.
Its page has a touch screen, so the real `pointer-coarse:` rules apply.
Do not copy a coarse rule or set the floor with a stylesheet in another instance.
A test of a pure calculation on coordinates, boxes, or shapes goes in `geometry/`, the `geometry` project, which runs in Node.
State each tolerance with the geometry matchers (`toContainBox`, `toMatchBox`, `toBeNear`) and a named value: one from `helpers/geometry/tolerance.ts`, or a file constant that gives its reason.
`geometry-tolerance-boundary.test.ts` stops `toBeCloseTo` and a comparison through `Math.abs` in the three geometry folders.

A browser test whose subject is the result for a reader who asks for reduced motion goes in `browser/reduced-motion/`, the `reduced-motion` instance, which `test:reduced-motion` runs.
Its page asks for reduced motion, and Motion is real.
Thus the hooks, the `motion-reduce:` and `motion-safe:` rules of the CSS, and Motion all read the platform setting.
Do not stub `matchMedia` with the reduced-motion query in a browser test: the stub reaches only the hooks.
A case of the Motion setting of `AppearanceProvider` stays in its instance and adds the root class with `holdRootClass`.

10.6 A browser test starts at the viewport that `vitest.browser.config.ts` declares.
Vitest resets the page to it before each file, so a file inherits no size from the file before it.
A file whose geometry needs another size states it once, as `beforeAll(() => page.viewport(w, h))`.
`test-isolation-boundary.test.ts` holds that placement.
A call inside an `it` reaches the later cases of the file, and nothing restores the size there.

10.7 The `ui` tests also run with the React Compiler on (`test:compiler`, `vitest.compiler.config.ts`), and CI runs them in a job of its own.
The compiler caches a value on the identity of its inputs, so render code must not read a mutable object.
`use-grid-table.ts` is the only grid module that reads the TanStack table during render.
Only an action or an effect reads the engine handle, and [`engine-handle-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/engine-handle-boundary.test.ts) holds that rule.
The [`no-value-import-from-tanstack-table`](../../../.biome/plugins/no-value-import-from-tanstack-table.grit) Biome plugin stops a value import from TanStack outside that module and its `engine` folder.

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

10.9 A case that runs longer than its time limit fails, but its body does not stop.
JavaScript cannot cancel a pending promise, so the body continues at its next `await` while a later case runs.
A write to shared state at that point changes the later case.
Vitest aborts the `signal` of the test context before the next case starts.
When a case writes shared state after an `await`, take `{ signal }` from the test context.
Call `signal.throwIfAborted()` after the last `await` and before the write.

Shared state is the module registry, a global, the environment, and the clock.
It is also the mock registry, a spy on a global or a prototype, and a module-scope `let`.
A global includes a constructor or a namespace, such as `URL` or `Math`, because a static on it outlives the case.
Web storage, the session history, and the attributes, classes, and style of the root and body elements are shared state too.
So is the implementation of a mock that a module exports, because `clearMocks` keeps it.
Another write to the DOM is out of scope, because `cleanup`, the residue guard, and the page reset of the browser suite undo it.

A helper that writes shared state counts as a write.
That includes a helper in the same file and a helper that the file imports from a `__tests__` tree.
It also includes a function of the source tree that resets module-scope state, such as `resetDocumentCache`.
[`test-isolation-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts) holds this rule.

A `finally` in the case does not run after a timeout while the body waits.
Thus a stub that a `finally` restores stays on the shared window.
Restore a stub in `onTestFinished`, which runs after a case that times out.

Each project except `integration` keeps one module registry for each worker (`isolate: false`).
There, a module mock of one file (`vi.mock`) or a `vi.resetModules()` reaches the files that run after it.
Put a global double in `setup/`.
A suite that needs its own module mock goes in `boundary/` with no `-boundary` suffix.
The `integration` project runs it in a fork.
[`test-isolation-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts) holds this rule.

10.10 Each Biome plugin in `.biome/plugins/` has fixtures in `biome-plugin-boundary.test.ts`.
A fixture line that ends in `// flag` must get a diagnostic from its plugin, and each other line must get none.
A new plugin adds fixtures that it reports and fixtures that it does not report.
The gate also proves the `includes` of each plugin in `biome.json`.
A new plugin adds an entry to `SCOPE`: a directory in its scope and a path out of it.
The gate lints its first fixture at both paths with the real config.
A diagnostic message is a plain string with no escape, because Grit garbles the text after an escape.

10.11 A browser test waits for a signal with a deadline through `budget()`, which scales on CI, never for a fixed time.
A hold goes through `pause()` in `browser/helpers/wall-clock.ts`, which gives its reason.
A `budget()` wait stays below the time limit of its case.
`browser-wait-boundary.test.ts` holds the rule.
The `Browser stress` workflow (`browser-stress.yml`) runs the browser suite each week under CPU load, with fixed shuffle seeds.
A run of `ui` that does not pass prints the command that replays it, with its seed and its shard.
A test that fails only on some runs has a cause.
Report it, and fix the cause in a change of its own.
Do not skip the test.
Re-run a failed job only as [CLAUDE.md](../../../CLAUDE.md) §4.7 says.

10.12 Each case in `ui` makes at least one assertion at run time.
A case that makes none fails, because its pass checks nothing.
A type assertion (`expectTypeOf`) does not count: a type case goes in a `*.test-d.ts` file, which `check-types` reads.
The `requireAssertions` option of the root `vitest.shared.mts` holds the rule in each suite of the repository.
Before each case, that file also restores the spies and the stubs and clears the mock calls.
Thus a test file restores nothing itself.
The file also shuffles the files of each suite and the cases of each file, with a new seed on each run.
Thus an order dependency fails early.
Replay a red run with `VITEST_SEED=<seed>`, never with `--sequence.seed`: in `ui`, a flag on the command line replaces the sequence of each project.
In `ui`, use the replay command that the red run prints.

10.13 A jsdom case that needs the whole fake clock takes the `clock` fixture of `helpers/fake-clock.ts`.
The fixture fakes each clock except `Intl` (#3616).
A cache of formatters, such as that of `DateFormatter` in `@internationalized/date`, keeps a fake formatter for the later files of the worker.
The fixture moves the clock in `act`, so the React commits that follow are done.
Where each case of a block depends on time, call `onFakeClock()` in the `describe` block, never at file level.
A case that fakes only some clocks, such as `Date`, names them with `toFake`.
The setups also restore the environment and the clock after each case (`restoreTestState`).
A case stubs an accessor with `vi.spyOn(target, key, 'get')`, and does not save its descriptor to restore it.
`stubClipboard` sets the clipboard, which jsdom does not have.
[`test-isolation-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts) holds these rules.

10.14 A case times only its own work.
The first load of a module transforms and evaluates it.
On a busy machine with a cold cache, that load can take longer than the budget of the case or of a `findBy`.
The pre-push gate after an edit to a config is such a machine.
So when a case starts the first load of a heavy lazy module, load the module at collection.
Put a bare `import` of it in the test file, with a comment that names what starts the load.
Collection runs under no budget.
A hook does not, so do not load the module in a `beforeAll`.
The case still runs its own `import()`, which then comes from the module registry.
A heavy scan, such as a TypeScript program, also runs at collection (`nodeScan` in `packages/ui/vitest.config.ts`).

A light module does not need an early load, and neither does a module whose imports the setup files already load.
Before you add one, measure the case before and after, with a cold cache (`--fsModuleCache=false`) and with other processes on each core.
Keep the early load only when the case gets faster.

Do not load a module early when the case tests that load.
An example is a gate that loads a module only for an editable grid.
A suite that resets the modules before each case (`vi.resetModules()`) loads them again in each case.
There, an import at collection still pays the transform one time.
An app test reaches another package only through its public entry (§1.1), so it cannot load an internal module of that package early.

10.15 A check of an ARIA id reference names the element, not the id.
Use `toControl`, `toHaveActiveDescendant`, `toBeLabelledBy`, and `toBeDescribedBy` (`helpers/aria-references.ts`).
To read the element that a reference names, use `ariaTarget` or `ariaTargets`.
A literal id that a case gives as a prop stays a `toHaveAttribute` check.
The [`no-hand-written-aria-check`](../../../.biome/plugins/no-hand-written-aria-check.grit) Biome plugin holds this rule and the rule of §10.16 in the `ui` tests.

10.16 A check of ARIA state uses the matcher of that state.
For `aria-expanded`, use `toBeExpanded` or `toBeCollapsed` (`helpers/aria-state.ts`), and `not.toHaveAttribute('aria-expanded')` for an element that is no disclosure.
For the on state of `aria-pressed` and `aria-checked`, use the jest-dom matchers `toBePressed` and `toBeChecked`.
For the off state, use `toBeUnpressed` and `toBeUnchecked`, not `not.toBePressed` or `not.toBeChecked`, because jest-dom passes those when the attribute is absent.
The matchers of `helpers/aria-state.ts` refuse `not`, so an absent attribute cannot pass as the off state.
For `role`, use `toHaveRole`.
Do not read the state with `getAttribute(...)` and `toBe`.
Assert an attribute with `toHaveAttribute`, not with `hasAttribute(...)` and `toBe`, because then a failure shows the element.

10.17 A jsdom test drives a user through `setupUser` (`helpers/setup-user.ts`), or through the `user` of the `clock` fixture.
A case that acts more than once makes one user and keeps it.
Thus a held key or a pointer state carries to the next action.
The [`no-user-event-outside-setup-user`](../../../.biome/plugins/no-user-event-outside-setup-user.grit) Biome plugin holds this rule in each test tree except the browser tree.

10.18 A test result does not depend on the machine.
The root `vitest.shared.mts` sets the time zone to UTC when the config loads, so each worker and each browser page gets it.
`setup/locale-guard.ts` of `ui` fails a run that is not in UTC or not in the `en-US` locale.
The config writes one warning when Node is not the major version of `.node-version`, which CI runs.
A jsdom case of `ui` that fetches a URL that is not local fails (`helpers/fetch-guard.ts`).
A local URL has no host, or a loopback host.
Give each request a local URL, or stub `fetch` in the case.

10.19 A setup file of a project reaches as little of the source as it can.
Vitest runs each file of a project when the import graph of a setup file reaches a changed file.
Thus the `unit` project does not load the grid modules in its setup.
Each file of `unit` whose static imports reach a grid loader imports `setup/grid-modules.ts` itself, and no other file imports it.
[`grid-preload-boundary.test.ts`](../../../packages/ui/src/__tests__/boundary/grid-preload-boundary.test.ts) holds this rule.
