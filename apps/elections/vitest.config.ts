import { defineConfig } from 'vitest/config'
import { sharedTest } from '../../vitest.shared.mts'

/**
 * The test harness of the app. Most tests cover the pure modules: the parser
 * of civicAPI, the registry, the URL codec, and the race math. None of them
 * touch a DOM, so the environment is node. A test of a hook or a component
 * opens with `// @vitest-environment jsdom`, and only that file runs in jsdom.
 *
 * A route handler of `app/api` imports by the `@/` paths of the tsconfig, so the
 * resolver reads them.
 */
export default defineConfig({
	resolve: { tsconfigPaths: true },
	test: {
		...sharedTest,
		environment: 'node',
		setupFiles: ['shared/testing/setup'],
	},
})
