import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import {
	docblockEnvironment,
	docsTestDir,
	walkSource,
} from './src/__tests__/helpers/walk-source.ts'
import { splitSequencer } from './src/__tests__/setup/split-sequencer.ts'
import { assertions, budgets, CI, cleanup, coverage, reporters, sequence } from './vitest.base.ts'

// The test files that open with `// @vitest-environment node`: the `pure`
// project runs exactly these, and `unit` and `docs` exclude them. The scan skips
// `geometry/`, which the `geometry` project runs by path. The docblock is the
// one declaration (Vitest reads it too) and this scan turns it into a
// project so the runner groups the files by `groupOrder`. Under
// `isolate: false` a worker keeps its environment and module graph only while
// the environment stays the same; left in `unit`, the shuffle interleaved
// these files with the jsdom ones and every crossing rebuilt both, measured at
// twice the suite's wall clock.
function nodeEnvironmentFiles(): string[] {
	const files: string[] = []

	for (const dir of [join(import.meta.dirname, 'src/__tests__'), docsTestDir]) {
		walkSource(
			dir,
			(file, content) => {
				if (/\.test\.tsx?$/.test(file) && docblockEnvironment(content) === 'node') {
					files.push(relative(import.meta.dirname, file))
				}
			},
			new Set(['browser', 'boundary', 'compiler', 'docs-build', 'geometry']),
		)
	}

	return files.sort()
}

/** The test files with the node docblock (see `nodeEnvironmentFiles`). */
export const nodeFiles = nodeEnvironmentFiles()

// The boundary suites that read files outside this package: the rule documents,
// the agent definitions, the Dockerfiles, `package.json`, and the lockfile at the
// repository root, the CI workflows, the Biome plugins, and the sources of the
// apps and of the other packages. They run as the `workspace` project, which the
// `test:workspace` task of turbo runs with those files as its inputs. Thus an
// edit outside ui does not clear the cache of the whole ui suite.
const workspaceScans = [
	'src/__tests__/boundary/app-gap-boundary.test.ts',
	'src/__tests__/boundary/app-hook-file-boundary.test.ts',
	'src/__tests__/boundary/app-page-title-boundary.test.ts',
	'src/__tests__/boundary/biome-plugin-boundary.test.ts',
	'src/__tests__/boundary/cadence-boundary.test.ts',
	'src/__tests__/boundary/catalog-wording-boundary.test.ts',
	'src/__tests__/boundary/claude-citation-boundary.test.ts',
	'src/__tests__/boundary/commit-dash-boundary.test.ts',
	'src/__tests__/boundary/compiler-opt-out-boundary.test.ts',
	'src/__tests__/boundary/controlled-language-boundary.test.ts',
	'src/__tests__/boundary/date-text-boundary.test.ts',
	'src/__tests__/boundary/dockerfile-pin-boundary.test.ts',
	'src/__tests__/boundary/drag-cursor-boundary.test.ts',
	'src/__tests__/boundary/hydration-gate-boundary.test.ts',
	'src/__tests__/boundary/icon-name-boundary.test.ts',
	'src/__tests__/boundary/inline-scroll-boundary.test.ts',
	'src/__tests__/boundary/intl-precompile-boundary.test.ts',
	'src/__tests__/boundary/panel-close-boundary.test.ts',
	'src/__tests__/boundary/playwright-image-boundary.test.ts',
	'src/__tests__/boundary/recipe-boundary.test.ts',
	'src/__tests__/boundary/release-age-boundary.test.ts',
	'src/__tests__/boundary/vitest-config-boundary.test.ts',
]

// The settings of the two projects that scan source text: `boundary` and
// `workspace`. Each project also declares `isolate: false` itself, because
// `test-isolation-boundary.test.ts` reads that line in each project.
//
// The suites run no setupFiles, so the shared budget below governs them by a
// rationale they never inherit: it is sized against `asyncUtilTimeout`, and
// nothing here awaits anything. Every body in the project is synchronous, which
// also means the budget cannot interrupt one: a scan that never returns holds
// the runner's timer with it. What it can do is fail a slow run, and the
// pre-push gate makes runs slow: `lefthook` drives `check-types` and
// `test:changed` through `turbo` at once, so a `tsc` pass competes with these
// for the same cores. `tsdoc-coverage-boundary` builds a TypeScript program and
// crossed the 5s default there on contention alone, which the note below says a
// budget must never encode. Flat and wide, then: a typical file of the project
// takes a small part of it, so a budget this size fails only work that has
// genuinely stopped moving.
//
// A suite that opens a TypeScript project, or parses a tree, does that scan at
// collection, in the body of its `describe`, and each case asserts on the
// result. Collection runs under no budget. In a case, the scan counts against
// the budget of whichever case runs first, and in a `beforeAll` it counts
// against the shorter budget of a hook.
const nodeScan = {
	environment: 'node',
	pool: 'threads',
	testTimeout: 30_000,
} as const

// Vitest keeps no module on disk that calls `import.meta.glob(`, because the
// result depends on the files that the glob matches. The check reads that
// exact text, so a typed call such as `import.meta.glob<Record<string, unknown>>(`
// passes it, and the cache keeps the old expansion. After a rename of a kata
// file, the cached `default-value-boundary.test.ts` then imports a file that is
// gone. CI restores the cache, so the failure also occurs there. This generator
// keeps each glob call out of the cache, typed or not.
const typedGlob = /import\.meta\.glob\s*</

function skipGlobCache({ sourceCode }: { sourceCode: string }): false | undefined {
	return typedGlob.test(sourceCode) ? false : undefined
}

const globCache: Plugin = {
	name: 'midgard:glob-cache',
	configureVitest({ defineCacheKeyGenerator }) {
		defineCacheKeyGenerator(skipGlobCache)
	},
}

// A bare `ui/*` import resolves through the `exports` map of `package.json`.
// Vitest keys a cached module on its own text and on the config, and not on
// that map. So after a change to the map, a module with the same text keeps
// the old resolution. When `form` became a module, each docs page that imports
// `ui/form` kept the path of the old component. That folder was gone, and the
// pages failed in CI too. This generator adds the map to the key of each module
// that imports `ui/*`, so a change to the map makes those keys miss.
const UI_EXPORTS = JSON.stringify(
	(
		JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
			exports: unknown
		}
	).exports,
)

const uiSpecifier = /['"]ui\//

function keyOnExports({ sourceCode }: { sourceCode: string }): string | undefined {
	return uiSpecifier.test(sourceCode) ? UI_EXPORTS : undefined
}

const exportsCache: Plugin = {
	name: 'midgard:exports-cache',
	configureVitest({ defineCacheKeyGenerator }) {
		defineCacheKeyGenerator(keyOnExports)
	},
}

/** The plugins of each project: the two cache key generators above. */
export const cachePlugins = [globCache, exportsCache]

// Setup files for the jsdom projects (unit, docs, integration). The first one
// also gives `expect` the ARIA and geometry matchers (`setup/aria.ts`,
// `setup/geometry.ts`).
const setupFiles = [
	'./src/__tests__/setup/index.ts',
	'./src/__tests__/setup/console-guard.ts',
	'./src/__tests__/setup/fetch-guard.ts',
	'./src/__tests__/setup/module-mocks.ts',
	'./src/__tests__/setup/restore-prototype-focus.ts',
	'./src/__tests__/setup/catalogs.ts',
]

/**
 * The setup files of the `docs` project: the jsdom setup files, and the load of
 * the grid modules (`setup/grid-modules.ts`).
 *
 * @remarks
 * The `unit` project does not load the grid modules in its setup. Vitest runs
 * each test file of a project when the import graph of a setup file reaches a
 * changed file, and the grid modules reach about half of the source. Thus each
 * file of `unit` whose imports reach a grid loader imports
 * `setup/grid-modules.ts` itself (`grid-preload-boundary.test.ts`). The pages of
 * the docs load through an `import()`, which the static walk of that boundary
 * does not follow, so the `docs` project keeps the load in its setup.
 */
export const docsSetupFiles = [...setupFiles, './src/__tests__/setup/grid-modules.ts']

/**
 * The test options of each project. The inline projects below inherit them
 * from the root `test` block, and each project of the array can change one.
 * The `docs` project is in a file of its own (`vitest.docs.config.ts`), and
 * such a project inherits no option of the root config. Thus that file spreads
 * this object.
 */
export const projectDefaults = {
	environment: 'jsdom',
	// Vitest caps a pool at one fewer worker than the machine has cores. Local
	// runs lift the cap to one per core; CI keeps the default, because its
	// agents are shared and the scaled timeouts below assume that slack.
	//
	// Measured at 4 cores, where the extra worker is clearly worth it. It buys
	// less as the count rises: under `isolate: false` each worker pays for its
	// own module graph, so the gain from one more shrinks while that cost stays
	// flat. Re-measure before you trust this on a much larger machine.
	...(CI ? {} : { maxWorkers: '100%' }),
	globals: true,
	expect: assertions,
	// Keep the transformed module graph on disk between runs. A warm cache cuts
	// most of the transform time of the `unit` project, and much of its import
	// time. The cache lives under the workspace root's node_modules. CI keys it
	// on the turbo hash of the packages that ui resolves (ci.yml), so a change
	// to those packages starts a cold cache. Vitest 5 turns the cache on by
	// default. The option stays here because the cache of CI depends on it.
	fsModuleCache: true,
	// The budgets of `vitest.shared.mts`, which `src/__tests__/setup/index.ts`
	// gives to Testing Library. The hooks of ui get a longer budget on CI too.
	...budgets,
	hookTimeout: CI ? 15_000 : 10_000,
	// Vitest processes no CSS, and it gives each CSS import an empty module.
	// An import with `?url` does not want the CSS but its URL, so it goes to
	// Vite, which gives the path of the file, as the dev server does. Without
	// it, the docs shell (`app/root.tsx`) renders its stylesheet link with an
	// empty `href`, and React warns.
	css: { include: [/\.css\?url$/] },
	// See `vitest.shared.mts`. `resetModules` is barred too; see the unit project
	// below.
	...cleanup,
}

// The inline projects of this config, in the order of their groups.
const projects = [
	{
		// The jsdom suites of `src/__tests__`. The jsdom suites of the docs app
		// run in the `docs` project (`vitest.docs.config.ts`) with these settings.
		test: {
			name: 'unit',
			setupFiles,
			pool: 'threads',
			// `isolate: false` keeps the evaluated module graph across a
			// worker's files, and does not rebuild it for each one. That
			// rebuild is where this suite spent most of its time.
			//
			// The price is a shared module registry and a shared jsdom window
			// across the files a worker runs. No file here can declare a
			// per-file `vi.mock` or call `vi.resetModules()`: see
			// `src/__tests__/setup/module-mocks.ts` for the global doubles it
			// replaces, and `test-isolation-boundary.test.ts`, which enforces
			// the rule. The suites that need their own mock live in
			// `integration` below, which keeps process isolation on forks.
			isolate: false,
			include: ['src/__tests__/**/*.test.{ts,tsx}'],
			// The browser suite (vitest.browser.config.ts) verifies behavior
			// jsdom can't (layout/color geometry and, in its floating-ui
			// project, real-floating-engine focus trapping) so it may not
			// run under this jsdom config. The compiler/ suite runs only in
			// the compiled run (vitest.compiler.config.ts), and the
			// docs-build/ suite only after the docs build
			// (vitest.docs-build.config.ts). The boundary/
			// suites run in the two projects below, the node-docblock
			// files in `pure`, and the geometry/ suites in `geometry`.
			exclude: [
				...configDefaults.exclude,
				'src/__tests__/browser/**',
				'src/__tests__/compiler/**',
				'src/__tests__/docs-build/**',
				'src/__tests__/boundary/**',
				'src/__tests__/geometry/**',
				...nodeFiles,
			],
		},
	},
	{
		// Pure-function suites, selected by their `// @vitest-environment
		// node` docblock (see `nodeEnvironmentFiles` above): a plain node
		// environment on one shared worker, with no jsdom, no module
		// doubles, and no RTL setup. The setup is the locale guard, because
		// the format tests live here, the geometry matchers, which each
		// project gives to `expect`, and the restore after each test. A file here cannot reach the
		// shared jsdom window by accident, and
		// `node-environment-boundary.test.ts` keeps the docblock and the
		// file's DOM use in step both ways.
		test: {
			name: 'pure',
			environment: 'node',
			pool: 'threads',
			isolate: false,
			setupFiles: [
				'./src/__tests__/setup/locale-guard.ts',
				'./src/__tests__/setup/aria.ts',
				'./src/__tests__/setup/geometry.ts',
				'./src/__tests__/setup/restore.ts',
				'./src/__tests__/setup/console-guard.ts',
				'./src/__tests__/setup/catalogs.ts',
			],
			include: nodeFiles,
		},
	},
	{
		// Architectural boundary suites (*-boundary.test.ts): node:fs walks
		// over source text, no DOM, no React, no mocks. A plain node
		// environment on one shared worker strips the per-file fork + jsdom
		// + setup cost they'd pay in the integration project below, which
		// serializes into real wall clock on few-core CI agents.
		test: {
			name: 'boundary',
			...nodeScan,
			isolate: false,
			include: ['src/__tests__/boundary/*-boundary.test.ts'],
			exclude: [...configDefaults.exclude, ...workspaceScans],
		},
	},
	{
		// The boundary suites in `workspaceScans`, with the settings of `boundary`.
		test: {
			name: 'workspace',
			...nodeScan,
			isolate: false,
			include: workspaceScans,
		},
	},
	{
		// Integration suites: the ones that vi.mock a shared source module
		// (map-points-render) and need forks' per-file module graph for
		// the mock to stay authoritative. A suite that needs a cold
		// module registry belongs here too: `vi.resetModules()` is barred
		// in the shared-registry projects, so a case that must re-evaluate
		// a module to empty its module-scope state
		// (code-block-load-shiki, for the worker and the memo cells of
		// `code-shiki`) cannot run above. A
		// suite that sets `process.env.TZ` belongs here too: a worker thread
		// keeps the zone it started with, and a fork reads the change
		// (chart-time-zone).
		//
		// Nothing else belongs here. Each file here pays a fork and a
		// fresh jsdom, which the pool above pays once per worker. The
		// virtualizer, canvas, and PDF suites that declare no mock ran
		// here once, and they pass on the shared window: the residue
		// guard holds them to its terms. Moving those files shortened the
		// jsdom run.
		test: {
			name: 'integration',
			setupFiles,
			pool: 'forks',
			include: ['src/__tests__/boundary/**/*.test.{ts,tsx}'],
			exclude: [...configDefaults.exclude, '**/*-boundary.test.ts'],
		},
	},
	{
		// Computational geometry (src/__tests__/geometry/): the pure
		// functions that turn coordinates, boxes, and shapes into other
		// coordinates, boxes, and shapes. Map projection, winding, and
		// topology, the chart scales and marks, and the dashboard layout
		// are examples. It has the settings of `pure`: a plain node
		// environment on one shared worker. The layout geometry that needs
		// a real engine runs in the `geometry` instance of
		// vitest.browser.config.ts. `pnpm test:geometry` runs the two.
		//
		// Each file still opens with `// @vitest-environment node`, so
		// `node-environment-boundary.test.ts` keeps the file clear of the
		// DOM. The project is last in the array, so the `groupOrder` of
		// each project above stays the same.
		test: {
			name: 'geometry',
			environment: 'node',
			pool: 'threads',
			isolate: false,
			setupFiles: [
				'./src/__tests__/setup/locale-guard.ts',
				'./src/__tests__/setup/aria.ts',
				'./src/__tests__/setup/geometry.ts',
				'./src/__tests__/setup/restore.ts',
				'./src/__tests__/setup/console-guard.ts',
			],
			include: ['src/__tests__/geometry/**/*.test.ts'],
		},
	},
]

/** The `groupOrder` of the `docs` project: the group after the inline projects. */
export const docsGroupOrder = projects.length

/** The config file of the `docs` project. The compiled run replaces it. */
export const docsProject = './vitest.docs.config.ts'

export default defineConfig({
	plugins: cachePlugins,
	test: {
		...projectDefaults,
		// `shuffle` selects RandomSequencer, which drops the project grouping
		// BaseSequencer applies. Every project's files then land in one queue, and
		// a worker is terminated at each crossing: along with the module graph
		// `isolate: false` exists to keep. Each inline project takes its
		// `groupOrder` from its position in `projects` (unit, pure, boundary,
		// workspace, integration, then geometry) which restores the grouping; the shuffle still applies
		// inside each group. The `docs` project runs in the group after them
		// (`docsGroupOrder`), not in the group of `unit`: a worker of one
		// project cannot run a file of the other, so a shared group ends a
		// worker at each crossing. Deriving it means a new project can neither omit the
		// field nor collide with a sibling, and a project that set it alone would
		// replace the resolved sequence rather than extend it, losing `shuffle`
		// and `seed`.
		//
		// Replay a red run with the command that it prints (`reporters` below),
		// or with `VITEST_SEED=<seed> pnpm test` and its shard, never with
		// `--sequence.seed`: a CLI override is shallow-merged over each project's
		// `test` block, so it replaces the resolved sequence object and drops
		// `groupOrder` with it, which reorders the very queue the failure came
		// from.
		// The sequencer deals the files to the shards in turn, in the order of
		// their paths (`split-sequencer.ts`). It shuffles as `RandomSequencer`
		// does, so `seed` still replays a run.
		sequence: { ...sequence, sequencer: splitSequencer([]) },
		// A run that does not pass prints the command that replays it
		// (`replayReporter` in `vitest.base.ts`).
		reporters,
		// The source that a run with `--coverage` measures (`coverage` in
		// `vitest.base.ts`). Each shard writes a JSON report, and
		// `scripts/coverage/merge.ts` merges the reports with the reports of the
		// browser suite.
		coverage: { ...coverage, reportsDirectory: 'coverage/jsdom' },
		projects: [
			...projects.map((project, groupOrder) => ({
				...project,
				test: { ...project.test, sequence: { ...sequence, groupOrder } },
			})),
			docsProject,
		],
	},
})
