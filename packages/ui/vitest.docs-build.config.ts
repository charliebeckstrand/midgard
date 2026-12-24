import { defineConfig } from 'vitest/config'
import { splitSequencer } from './src/__tests__/setup/split-sequencer.ts'
import { assertions, cleanup } from './vitest.base.ts'

/**
 * The suite of the docs build (src/__tests__/docs-build/). It reads the output
 * of `docs:build`, so it runs apart from the other suites and after the build.
 * The turbo task `test:docs-build` builds the docs app first:
 *
 * ```sh
 * pnpm turbo run test:docs-build --filter=ui
 * ```
 *
 * The global setup serves the build with the paths of App Platform
 * (`scripts/docs/server.ts`), and gives its origin to the tests. CI runs the
 * suite in shards (`--shard`). The axe file, the touch target file, and the
 * keyboard walk hold most of the time of the suite. So each shard runs them,
 * and each file reads only its part of the pages (`setup/shard.ts`). The
 * shards divide the other files.
 */
export default defineConfig({
	test: {
		name: 'docs-build',
		environment: 'node',
		include: ['src/__tests__/docs-build/**/*.test.ts'],
		globalSetup: ['./src/__tests__/setup/shard.ts', './src/__tests__/docs-build/setup/serve.ts'],
		// `base.test.ts` builds the docs a second time, with a base, and
		// `hydration.test.ts` loads pages in each of its many cases. The two hold
		// much more time than the other files. In the order of the paths, the
		// sequencer gave both to one shard, which then ran them one after the other.
		sequence: {
			sequencer: splitSequencer(
				['accessibility.test.ts', 'keyboard-walk.test.ts', 'touch-targets.test.ts'],
				['base.test.ts', 'hydration.test.ts'],
			),
		},
		// Each wait of Playwright has a limit of 30 s, far longer than a page load
		// in Chromium, so a page that does not hydrate fails with the error of
		// Playwright, before the limit of the case.
		testTimeout: 60_000,
		hookTimeout: 60_000,
		// The page sweeps open one tab for each concurrent case, and the tabs share
		// the processor. The time of a case is thus its own work and its wait for
		// the other tabs. With the default of 5 tabs, the keyboard walk of a page
		// with many Tab stops came near the limit of the case on a CI runner. With
		// 3 tabs, the wait is shorter, and the suite takes about the same time.
		maxConcurrency: 3,
		// The assertion rule and the cleanup of each suite (`vitest.shared.mts`).
		// A poll waits for the page with the limit of a wait of Playwright. The page does
		// work for each step, such as the render of a sheet, and a busy machine
		// does that work more slowly. On a loaded runner, that time came near the
		// default limit of a poll, 1 s. The speed of the machine must change when
		// a case passes, never whether it passes (`budgets` in `vitest.shared.mts`).
		expect: { ...assertions, poll: { timeout: 30_000 } },
		...cleanup,
	},
})
