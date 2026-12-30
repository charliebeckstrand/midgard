import { defineConfig } from 'vitest/config'
import { maxWorkers, sequence, sharedTest } from '../../vitest.shared.mts'

// The unit project holds the tests of this package. The workspace project
// checks the Tailwind sources of each app, the rules of ui on its consumers,
// and the files of the repository. The Turbo task `test:workspace` tracks
// those inputs so an app source edit leaves the unit test cache in place.
// The diagram project tests the render script in `tools/diagram`. The script
// starts Chromium, so only the browser job of CI runs that project.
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
