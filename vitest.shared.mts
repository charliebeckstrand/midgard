/**
 * The test settings that each suite of the repository shares.
 *
 * @remarks
 * This file is the one source of these settings. The config of a package
 * spreads `sharedTest` into its `test` field, and adds only what differs. The
 * configs of ui (`packages/ui/vitest.base.ts`) take the parts one by one,
 * because each of its projects sets its own `include` and environment. The
 * file imports only the modules of Node, because the root workspace does not
 * install Vitest.
 */

import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'

/** Whether the run is on CI, where the budgets scale up. */
export const CI = Boolean(process.env.CI)

/**
 * The cleanup before each test. A `vi.spyOn`, a `vi.stubGlobal`, or a
 * `vi.stubEnv` otherwise outlives its test, and the next test gets the leak.
 *
 * - `restoreMocks` reverts each `vi.spyOn` spy. It does not touch a plain
 *   `vi.fn()`, so the stubs of the setup files stay.
 * - `clearMocks` drops the call history of each mock, so a shared mock carries
 *   no count into the next test. It keeps the implementation. `mockReset` would
 *   remove the implementations of the shared mocks, so the runs do not set it.
 * - `unstubGlobals` and `unstubEnvs` revert `vi.stubGlobal` and `vi.stubEnv`.
 *
 * Each runs before `beforeEach`, so a hook or a test body applies its setup
 * again with no change. Thus a test file restores nothing itself.
 */
export const cleanup = {
	restoreMocks: true,
	clearMocks: true,
	unstubGlobals: true,
	unstubEnvs: true,
} as const

/**
 * A test that makes no assertion fails (CONVENTIONS.md §10.12). Its body ran,
 * but nothing checked the result, so the pass says nothing. A type assertion
 * (`expectTypeOf`) does not count, because it does nothing at run time: the
 * type cases live in `*.test-d.ts` files, which `check-types` reads and Vitest
 * does not run.
 *
 * The option goes in the `expect` field of `test`. Vitest ignores a
 * `requireAssertions` at the top level of `test`.
 */
export const assertions = { requireAssertions: true } as const

/**
 * The time budgets of a node or jsdom suite. The speed of the machine must
 * change when a test passes, never whether it passes. A CI agent is slower and
 * noisier than a dev machine, so the budgets are larger on CI.
 *
 * `asyncUtilTimeout` is the budget of `waitFor` and `findBy` of Testing
 * Library. A suite that uses them gives it to Testing Library in a setup file
 * (`configure({ asyncUtilTimeout: inject('asyncUtilTimeout') })`). It stays
 * well below `testTimeout`, so a stuck wait fails with the last error of its
 * callback, and not as a test timeout.
 */
export const budgets = {
	testTimeout: CI ? 15_000 : 5_000,
	provide: { asyncUtilTimeout: CI ? 4_000 : 1_000 },
}

/**
 * The time zone of each run is UTC. A test that makes a local-time date
 * (`new Date(y, m, d)`) then gives the same day on each machine.
 *
 * @remarks
 * The assignment occurs when the config loads, in the main process. Node
 * applies a change of `TZ` to the whole process, so each worker thread gets the
 * zone. A fork and the browser of the browser suite get the zone through the
 * environment that they start with. A `test.env` value does not do this: it
 * comes into a worker thread after the thread starts, and the thread keeps the
 * zone of the main process. Thus a `test.env` pin passed only on a machine that
 * was already on UTC. `setup/locale-guard.ts` of ui fails a run in another zone.
 *
 * The runtime locale cannot be pinned here: Node reads the default of ICU when
 * the process starts. The `test` scripts export `LANG` before Node starts.
 */
process.env.TZ = 'UTC'

/**
 * The major version of Node that the repository pins in `.node-version`. CI
 * and the setup script of the cloud environment read the same file. Each
 * Dockerfile pins the same version, and `dockerfile-pin-boundary.test.ts` checks it.
 *
 * @remarks
 * The tests also pass on another major of Node, so a difference does not stop
 * the run. It writes one warning when the config loads. Thus a result that is
 * not the same as on CI has a cause that you can see.
 */
const PINNED_NODE = readFileSync(join(import.meta.dirname, '.node-version'), 'utf8')
	.trim()
	.replace(/^v/, '')

/**
 * Marks the run that wrote the warning. A run can load more than one config,
 * and each bundles its own copy of this file: ui loads `vitest.config.ts` and
 * then the config of a project. The test files that import `vitest.base.ts`
 * also load the file again in each worker. A worker thread and a fork copy
 * `process.env` when they start, after the config loads, so they get the mark.
 * A flag in module scope or on `globalThis` does not reach them.
 */
const NODE_WARNED = 'MIDGARD_NODE_PIN_WARNED'

if (
	process.versions.node.split('.')[0] !== PINNED_NODE.split('.')[0] &&
	process.env[NODE_WARNED] === undefined
) {
	process.env[NODE_WARNED] = '1'

	console.warn(
		`This run uses Node ${process.versions.node}; the repository pins Node ${PINNED_NODE} ` +
			'(.node-version), and CI runs that version.',
	)
}

/**
 * The variables that make a failed query of Testing Library short. A failed
 * `getBy*` prints the DOM of its container, and a failed `getByRole` prints
 * the markup of each element that has a role. Each print has color codes. Over
 * a long list, one failed query fills a large part of the context of an agent.
 *
 * - `DEBUG_PRINT_LIMIT` is the length of each print. With `0`, each print
 *   becomes `...`, so the error keeps the role and the name of each element.
 *   A larger limit does not help much, because the limit applies to each
 *   element of the role list, not to the error.
 * - `COLORS` set to `false` removes the color codes.
 *
 * The values also apply to `screen.debug()`. To see the DOM in a run of an
 * agent, give a length: `screen.debug(element, 100_000)`.
 */
export const agentOutput = { DEBUG_PRINT_LIMIT: '0', COLORS: 'false' } as const

/**
 * Sets {@link agentOutput} when an agent runs the tests. Turbo gives
 * `AI_AGENT` and `CLAUDECODE` to each task (`turbo.json`), and Vitest also
 * finds the agent from them. A person at a terminal keeps the full output. A
 * value that the caller sets stays, so an agent can get the full output in a
 * script of a package: `DEBUG_PRINT_LIMIT=7000 pnpm -F ui test:related <path>`.
 * Turbo does not give `DEBUG_PRINT_LIMIT` to a task, so the value does not
 * reach a run of `pnpm check`.
 *
 * @remarks
 * The call occurs when the config loads, in the main process. A worker thread
 * and a fork copy `process.env` when they start, so each test gets the values.
 * Testing Library reads them at each print.
 *
 * @param env - The environment to change.
 */
export function quietForAgent(env: Record<string, string | undefined>): void {
	if (!env.AI_AGENT && !env.CLAUDECODE) return

	for (const [name, value] of Object.entries(agentOutput)) env[name] ??= value
}

quietForAgent(process.env)

const SEED = process.env.VITEST_SEED

if (SEED !== undefined && !Number.isFinite(Number(SEED))) {
	throw new Error(
		`VITEST_SEED must be a number; received ${SEED}. A NaN seed corrupts the shuffle.`,
	)
}

/**
 * A shuffled order of the files and of the cases in each file, so that an
 * order dependency fails early. Each run takes a new seed, and the run prints
 * it. Replay a red run with `VITEST_SEED=<seed>`, never with
 * `--sequence.seed`: in ui, a flag on the command line replaces the sequence of
 * each project (`packages/ui/vitest.config.ts`).
 *
 * An app once kept the history record of a Drawer in module scope, and a case
 * read the record of the case before it. The order of the file hid the
 * dependency until a shuffle found it.
 */
export const sequence = { shuffle: true, ...(SEED ? { seed: Number(SEED) } : {}) }

// Turbo runs two tasks at once in `pnpm check` and in the CI job of the
// apps. Vitest defaults to all but one available CPU in each process.
// Limit each of these suites to half the CPUs and at most four workers.
// The cap also bounds the memory and transforms of isolated jsdom workers.
// The UI suite has its own worker policy and does not spread sharedTest.
export const maxWorkers = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)))

/**
 * The test options of a package without a harness of its own: an app, `auth`,
 * or `shared`.
 *
 * The transformed modules stay on disk between runs, as in ui. Most of the time
 * of these suites is the transform and the import of ui and shared, not the
 * tests, and a warm cache removes most of the transform. Vitest 5 turns the
 * cache on by default. The option stays here because the `test-outside-ui`
 * job in CI saves these entries (ci.yml).
 */
export const sharedTest = {
	include: ['src/__tests__/**/*.test.{ts,tsx}'],
	...cleanup,
	expect: assertions,
	fsModuleCache: true,
	sequence,
	maxWorkers,
	...budgets,
}
