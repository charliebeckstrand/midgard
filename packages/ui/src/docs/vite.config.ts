import path from 'node:path'
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { serverAssetUrls, serverStylesheetUrl } from './plugin/asset-urls.ts'
import { IMPORT_MAP_FILE } from './plugin/import-map.ts'
import { reactDocs } from './plugin/index.ts'
import { precompileMessages } from './plugin/messages.ts'
import { shikiSet } from './plugin/shiki-set.ts'
import { docsTarget } from './plugin/target.ts'

// The docs of ui: `pnpm --filter ui dev` serves them, and `docs:build`
// prerenders them to the client folder of the target (`plugin/target.ts`).
const { base, clientDir } = docsTarget()

export default defineConfig({
	// The root is this folder for each command, also for the preview server
	// that the prerender starts from the package folder.
	root: import.meta.dirname,
	base,
	plugins: [
		reactDocs({ clientDir }),
		precompileMessages(),
		serverAssetUrls(),
		serverStylesheetUrl(path.join(import.meta.dirname, 'app', 'app.css'), clientDir),
		tailwindcss(),
		reactRouter(),
	],
	server: {
		port: 3456,
	},
	// The dependency scan starts from each module of the app and from the Shiki
	// worker of `CodeBlock`, which no import reaches. Left to discovery, Vite
	// finds the packages of a page on its first visit, bundles again, and
	// reloads the page.
	optimizeDeps: {
		entries: [
			'app/**/*.tsx',
			'kit/**/*.tsx',
			'pages/**/*.tsx',
			'../components/code/code-shiki-worker.ts',
		],
	},
	// The build folder is out of the root (`plugin/target.ts`), so neither React
	// Router nor Vite empties it by default. Each build starts from an empty
	// folder, so no file of an earlier build stays in the output.
	build: { target: 'esnext', emptyOutDir: true },
	// The client build puts React and the router in one chunk, the shell with
	// each module that it imports in one more chunk, and the kit with each
	// module that it imports in a third. Floating UI, tailwind-merge, FormatJS,
	// and tabbable change only on an update, so they go in a vendor chunk. A
	// change to the shell thus does not rename the vendor chunk, and a reader
	// keeps it in the cache after a deploy. Motion stays in the shell: the group
	// would also take the lazy modules of Motion, and each page would load them
	// before it hydrates. The small packages, such as tinykeys, and the Lucide
	// icons also stay in the shell. The shell chunk also holds the
	// component events of the Event log, which each page imports. Thus a page
	// loads a few large chunks and not many small ones, and it makes fewer
	// requests. A lazy module, such as the sheet of the Event log, then finds
	// the modules that it shares with the kit in the kit chunk, and the build
	// splits no small chunk from them. The API entry stays out of the kit chunk,
	// because it loads on demand. The code of each page stays in the chunks of
	// that page.
	environments: {
		client: {
			build: {
				rolldownOptions: {
					// Each chunk imports a chunk of the groups by a fixed key, and an import
					// map in each page gives the file of each key (`plugin/import-map.ts`).
					// Thus a change to the shell renames only the shell, and not each chunk
					// that imports it. The other chunks keep their names in the imports, so
					// the map stays small.
					experimental: {
						chunkImportMap: {
							baseUrl: base,
							fileName: IMPORT_MAP_FILE,
							include: ['rolldown-runtime', 'framework', 'vendor', 'shell', 'kit'],
						},
					},
					output: {
						codeSplitting: {
							groups: [
								{
									name: 'framework',
									test: /node_modules[\\/](?:react|react-dom|react-router)[\\/]/,
									priority: 2,
								},
								{
									name: 'vendor',
									test: /node_modules[\\/](?:@floating-ui[\\/][^\\/]+|tailwind-merge|@formatjs[\\/][^\\/]+|intl-messageformat|tabbable)[\\/]/,
									priority: 1.5,
								},
								{
									name: 'shell',
									test: /[\\/]src[\\/]docs[\\/](?:app[\\/]root\.tsx|debug[\\/]component-events\.ts)$/,
									priority: 1,
								},
								{
									name: 'kit',
									test: /[\\/]src[\\/]docs[\\/]kit[\\/](?!api-entry)/,
									priority: 0,
								},
							],
						},
					},
				},
			},
		},
	},
	// The Shiki worker of `CodeBlock` needs the `es` format (see `CodeBlock`).
	// The worker bundles only the grammars and the themes of the docs
	// (`plugin/shiki-set.ts`).
	worker: { format: 'es', plugins: () => [shikiSet()] },
	// Tailwind runs through its Vite plugin. The `postcss.config.mjs` of the
	// repository is for the Next.js apps, so Vite does not look for one.
	css: { postcss: { plugins: [] } },
})
