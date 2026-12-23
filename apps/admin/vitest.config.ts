import { defineConfig } from 'vitest/config'
import { sharedTest } from '../../vitest.shared.mts'

/**
 * The test harness of the app.
 *
 * A test renders the chrome of the app, so the environment is jsdom. The
 * setup file unmounts each render, patches `Request` for a same-origin path,
 * and sets the `asyncUtilTimeout` of the shared config on Testing Library. A page
 * imports by the `@/` paths of the tsconfig, so the resolver reads them.
 */
export default defineConfig({
	resolve: { tsconfigPaths: true },
	test: {
		...sharedTest,
		environment: 'jsdom',
		setupFiles: ['shared/testing/setup'],
	},
})
