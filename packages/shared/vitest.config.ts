import { defineConfig } from 'vitest/config'
import { maxWorkers, sequence, sharedTest } from '../../vitest.shared.mts'

// Three projects. `unit` holds the tests of this package. `workspace` holds
// the tests that read more than one package: the checks that the apps and this
// package follow a rule of ui, and the checks of the repository files. The
// `test:workspace` task of turbo runs `workspace` with those files as its
// inputs, so an edit to an app does not clear the cache of `unit`. `diagram`
// holds the test of the render script in `tools/diagram`, which starts
// Chromium, so only the `browser` job of CI runs it.
const WORKSPACE = 'src/__tests__/workspace/**/*.test.ts'
const DIAGRAM = 'src/__tests__/diagram/**/*.test.ts'

export default defineConfig({
	test: {
		// The root runner orders files and allocates workers across projects.
		// The values in an inline project alone do not set its seed or cap.
		sequence,
		maxWorkers,
		projects: [
			{
				test: {
					...sharedTest,
					name: 'unit',
					exclude: [WORKSPACE, DIAGRAM],
					setupFiles: ['src/testing/setup.ts'],
					isolate: true,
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
			{
				test: {
					...sharedTest,
					name: 'diagram',
					include: [DIAGRAM],
					environment: 'node',
					testTimeout: 60_000,
				},
			},
		],
	},
})
