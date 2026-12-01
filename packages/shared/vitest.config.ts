import { defineConfig } from 'vitest/config'
import { sharedTest } from '../../vitest.shared.mts'

// Two projects. `unit` holds the tests of this package. `workspace` holds the
// tests that read more than one package: the checks that the apps and this
// package follow a rule of ui, and the checks of the repository files. The
// `test:workspace` task of turbo runs `workspace` with those files as its
// inputs, so an edit to an app does not clear the cache of `unit`.
const WORKSPACE = 'src/__tests__/workspace/**/*.test.ts'

export default defineConfig({
	test: {
		projects: [
			{
				test: {
					...sharedTest,
					name: 'unit',
					exclude: [WORKSPACE],
					setupFiles: ['src/__tests__/setup.ts'],
				},
			},
			{
				test: {
					...sharedTest,
					name: 'workspace',
					include: [WORKSPACE],
					environment: 'node',
					pool: 'threads',
					isolate: false,
					testTimeout: 30_000,
				},
			},
		],
	},
})
