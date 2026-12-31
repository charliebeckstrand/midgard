import { defineConfig } from 'vitest/config'
import { sharedTest } from '../../vitest.shared.mts'

// The WebKit job has the browser. The unit tests need no browser installation.
const webkit = ['src/__tests__/webkit/**/*.test.ts']

/**
 * The test harness of the app. Most tests touch no DOM, so the environment is
 * node. A test of a hook, or of a press in a component, opens with
 * `// @vitest-environment jsdom`, and only that file runs in jsdom. The
 * components compose `ui`, which has its own suite.
 *
 * A page of `app` imports by the `@/` paths of the tsconfig, so the resolver
 * reads them.
 */
export default defineConfig(({ mode }) => ({
	resolve: { tsconfigPaths: true },
	test: {
		...sharedTest,
		...(mode === 'webkit' ? { include: webkit } : { exclude: webkit }),
		environment: 'node',
		setupFiles: ['shared/testing/setup'],
	},
}))
