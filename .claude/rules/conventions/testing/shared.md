---
paths:
  - "**/__tests__/**"
  - "**/__benchmarks__/**"
  - "**/*.test.{ts,tsx}"
  - "**/vitest*.{ts,mts}"
  - ".biome/plugins/**"
---

## 10. Testing

The clauses for the browser suite only are in [`browser.md`](browser.md).
The compiler clauses, which load for the source of `ui` and their gates, are in [`compiler.md`](compiler.md).

10.1 Test locations:

| Scope | Location |
|---|---|
| App | `apps/<app>/src/__tests__/**/*.test.ts` |
| `ui` component | `packages/ui/src/__tests__/` |
| `ui` docs app | `packages/ui/src/docs/__tests__/` |
| `auth`, `shared` | `packages/<package>/src/__tests__/` |

In each tree, a test goes in the folder of the kind of its unit.
Its file name starts with the name of the unit.
A test that reads source by path, not by import, goes in `boundary/` with the `-boundary` suffix, because `vitest --changed` cannot select it.

10.2 Component tests render through the library's test renderer and query by `data-slot`, with `getSlot` for a slot that must be there (`no-hand-written-get-slot`).

10.3 Do not write a test that drives a third-party async lifecycle, such as fetch, virtualization, floating-ui, or pdfjs, because it flakes on CI.
Test the synchronous seam: a reducer, a callback, or a typed harness.

10.4 A `test` run with a path that finds no test file fails.

10.5 A guarantee that holds for every component of a kind goes in the shared corpus (`a11y/cases`), and a sweep asserts it.
An assertion on the DOM tree runs under jsdom, and an assertion on layout, computed style, or color runs in the browser suite.
A test that reads no DOM opens with `// @vitest-environment node` (`node-environment-boundary.test.ts`).
A geometry test goes in a `geometry` folder and states each tolerance with the geometry matchers and a named value (`geometry-tolerance-boundary.test.ts`).

10.9 A body that times out keeps running, so a case that writes shared state after an `await` takes `{ signal }` from the test context.
It calls `signal.throwIfAborted()` before the write.
Restore a stub in `onTestFinished`, not in a `finally`.
A suite that needs its own module mock goes in `boundary/` with no `-boundary` suffix, so the `integration` project runs it in a fork.
`test-isolation-boundary.test.ts` holds these rules, and its header defines shared state.

10.10 Each Biome plugin in `.biome/plugins/` has fixtures and a `SCOPE` entry in `biome-plugin-boundary.test.ts`.
A diagnostic message is a plain string with no escape.

10.11 A browser test waits with a deadline through `budget()`, and holds through `pause()`, never for a fixed time (`browser-wait-boundary.test.ts`).
A test that fails only on some runs has a cause.
Report it, and fix the cause in a change of its own.
Do not skip the test.
Prove the fix with the count mode of the [`bencher`](../../../agents/bencher.md) agent, in interleaved pairs under the same load.
The count is `fixed` when the base fails 5 times or more and the fix fails 0 times.
It is `not fixed` when the base fails 5 times or more and the fix fails one time or more.
It is `regressed` when the change fails 5 times or more and the base fails 0 times, and `none` otherwise.
For a change that does nothing, the chance that all k failures are on the base is C(N, k) / C(2N, k) for N pairs.
This chance is at most 1 in 2^k.
Re-run a failed job only as [`ci.md`](../../../skills/workflow/ci.md) §1 of the `workflow` skill says.

10.12 Each case in `ui` makes at least one assertion at run time (`requireAssertions`); a type case goes in a `*.test-d.ts` file.
The root `vitest.shared.mts` restores spies and stubs and shuffles files and cases, so a test file restores nothing itself.
Replay a red run with `VITEST_SEED=<seed>`, or with the replay command that the run prints, never with `--sequence.seed`.

10.13 A jsdom case that needs the fake clock takes the `clock` fixture of `helpers/fake-clock.ts`, or calls `onFakeClock()` in its `describe` block (`test-isolation-boundary.test.ts`).
The timers that a case fakes are the timers that jsdom schedules on.
Thus the jsdom setup of `ui` runs each timer that is left on the fake clock, and then removes the clock.
A case stops each timer that repeats in an `afterEach`, not in `onTestFinished`.
In an app or `shared`, a jsdom case that fakes `setTimeout` leaves the clock to the setup.
To fake only a part of the case, use `withFakeTimeouts` of `shared/testing/fake-timeouts`.
A call of `useRealTimers` in the case can drop the frame that jsdom waits for, and then no later frame of the file runs.

10.14 A case times only its own work.
When a case starts the first load of a heavy lazy module, import the module at collection.
A comment names what starts the load.
Keep such an import only when a cold-cache measure shows that the case gets faster.
An import that `preload-boundary.test.ts` makes necessary needs no measure.
It keeps the load out of the time limits on a busy machine.

10.15 A check of an ARIA id reference names the element, through `toControl`, `toBeLabelledBy`, and the other matchers of `helpers/aria-references.ts` (`no-hand-written-aria-check`).

10.16 A check of ARIA state uses the matcher of that state, such as `toBeExpanded` or `toBeUnpressed` from `helpers/aria-state.ts`, never `getAttribute` and `toBe`.

10.17 A jsdom test drives a user through `setupUser`, or the `user` of the `clock` fixture, and keeps one user for each case (`no-user-event-outside-setup-user`).

10.18 A test result does not depend on the machine.
Tests run in UTC and `en-US`, and a jsdom case of `ui` fetches only a local URL.

10.19 A setup file or a Vitest config imports as little of the source as it can (`preload-boundary.test.ts`, `vitest-config-boundary.test.ts`).
A change to a file that it reaches runs or uncaches each file of the project again.
Thus a test file of `integration` that reaches a loader of `helpers/lazy-modules.ts` imports `setup/lazy-modules.ts` itself.
The import comes after its other imports, so that the load binds the doubles of its `vi.mock` calls.
