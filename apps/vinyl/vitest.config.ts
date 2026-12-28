import { defineConfig } from 'vitest/config'
import { sharedTest } from '../../vitest.shared.mts'

/**
 * The test harness of the app. Most tests touch no DOM, so the environment is
 * node. A test of a hook, or of a press in a component, opens with
 * `// @vitest-environment jsdom`, and only that file runs in jsdom. The
 * components compose `ui`, which has its own suite.
 *
 * A page of `app` imports by the `@/` paths of the tsconfig, so the resolver
 * reads them.
 */
export default defineConfig({
	resolve: { tsconfigPaths: true },
	test: {
		...sharedTest,
		environment: 'node',
		setupFiles: ['shared/testing/setup', './src/__tests__/setup.ts'],
	},
})
