import path from 'node:path'
import type { UserConfig } from 'vite'

const root = path.join(import.meta.dirname, '..', '..')

// The worker of the docs server (`scripts/docs/renderer.ts`) and the server
// bundle of the docs build, with each package that they import. The image of
// the docs service has no `node_modules` (`Dockerfile.docs`). The output has
// the paths of the package, so the worker and the bundle are in the image where
// the docs server finds them. A config of its own, not an input of
// `vite.docs-server.config.ts`: the server runs no client code, and the worker
// renders the client code of each page. Run it after `docs:build`, which
// writes the bundle.
export default {
	build: {
		ssr: true,
		outDir: path.join(root, 'dist', 'docs-renderer'),
		target: 'node26',
		// Node keeps the source of each module in memory, so the source is small.
		minify: true,
		rolldownOptions: {
			input: {
				'scripts/docs/renderer': path.join(root, 'scripts', 'docs', 'renderer.ts'),
				'dist/docs/server/index': path.join(root, 'dist', 'docs', 'server', 'index.js'),
			},
			// The worker renders client modules, so their directives have no effect.
			onLog(level, log, handler) {
				if (log.code !== 'MODULE_LEVEL_DIRECTIVE') handler(level, log)
			},
			// The worker reads the exports of the bundle at run time.
			preserveEntrySignatures: 'strict',
			output: {
				entryFileNames: '[name].js',
				chunkFileNames: 'dist/docs/server/assets/[name]-[hash].js',
			},
		},
	},
	ssr: { noExternal: true },
} satisfies UserConfig
