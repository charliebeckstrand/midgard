import { defineConfig } from 'vitest/config'
// The import pins the time zone of the run (`vitest.shared.mts`).
import './vitest.base.ts'

export default defineConfig({
	test: {
		environment: 'jsdom',
		globals: true,
		setupFiles: ['./src/__benchmarks__/setup.ts'],
		// A mount bench of the largest kanban board or query tree reaches the
		// default heap limit of a worker before the garbage of its earlier
		// samples is gone. Vitest 4 ran it just under that limit, and Vitest 5
		// takes a little more.
		execArgv: ['--max-old-space-size=4096'],
		benchmark: {
			// The browser-mode suite (vitest.bench.browser.config.ts) needs real
			// layout and scroll geometry, so it can't run under jsdom.
			exclude: ['**/node_modules/**', 'src/__benchmarks__/browser/**'],
		},
	},
})
