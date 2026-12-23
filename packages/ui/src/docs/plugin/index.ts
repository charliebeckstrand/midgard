import path from 'node:path'
import { prefixRegex } from '@rolldown/pluginutils'
import { Piscina } from 'piscina'
import type { DevEnvironment, EnvironmentModuleNode, Plugin, ViteDevServer } from 'vite'
import { transformWithOxc } from 'vite'
import type { ShikiHighlight } from '../../components/code/code-shiki-highlighter.ts'
import { getOrCompute } from '../../utilities/get-or-compute.ts'
import { rootRedirect } from '../app/root-redirect.ts'
import { PLAYGROUND } from '../kit/names.ts'
import { collectEntries } from '../search/build/index.ts'
import type { SearchEntry } from '../search/types.ts'
import type { BarrelApi } from './api.ts'
import { TASKS_AHEAD, createApiWorker } from './api.ts'
import { labelPage } from './component-events.ts'
import type { ExampleCode, Highlight, Parser } from './examples.ts'
import { CODE, loadCodes, readModule, readModules, toCodeKey, toPageFile } from './examples.ts'
import type { HighlightTask } from './highlight-worker.ts'
import { PAGE, buildPage, formatRoute } from './page-model.ts'
import type { Page, PageLink } from './pages.ts'
import { findPages } from './pages.ts'
import { readPlayground } from './playground-source.ts'
import { formatSkeletons, isSkeletonBarrel } from './skeletons.ts'

const VIRTUAL = 'virtual:docs/'

const API = `${VIRTUAL}api/`

const PAGES = `${VIRTUAL}pages`

const SEARCH = `${VIRTUAL}search`

const SKELETONS = `${VIRTUAL}skeletons`

/** The ms with no edit, after an edit, before the search loads again (`staleSearch`). */
const SEARCH_RELOAD_DELAY = 2000

/** The resolved id of a virtual module. */
function virtualId(name: string): string {
	return `\0${name}`
}

/** The data of `virtual:docs/pages`: the link of each page. */
function formatLinks(pages: readonly Page[]): string {
	return data(
		pages.map(({ path, name, category, tabs }): PageLink => ({ path, name, category, tabs })),
	)
}

/** The routes that the pages give (`app/routes.ts`): the path, the folder and the tabs of each page. */
function formatRoutes(pages: readonly Page[]): string {
	return JSON.stringify(pages.map(({ path, folder, tabs }) => [path, folder, tabs]))
}

/**
 * A module whose default export is `value`. `JSON.parse` of a string is
 * faster to parse than the same data as an object literal.
 */
function data(value: unknown): string {
	return `export default JSON.parse(${JSON.stringify(JSON.stringify(value))})`
}

/**
 * The Vite plugin of the docs. It gives six virtual modules, each of which
 * exports data:
 *
 * - `virtual:docs/page/<folder>`: the model of a page or a tab, from its `page.ts` ({@link buildPage}).
 * - `virtual:docs/api/<barrel>`: the API data of a barrel, such as `components/button` ({@link createApiWorker}).
 * - `virtual:docs/pages`: the link of each page ({@link findPages}).
 * - `virtual:docs/code/<folder>`: the code of each example in a folder of `pages/`, highlighted ({@link loadCodes}).
 * - `virtual:docs/search`: the entries of the search of the docs ({@link collectEntries}).
 * - `virtual:docs/skeletons`: each skeleton that a barrel exports ({@link formatSkeletons}).
 *
 * A `page.ts` is the source of a page and the file of its route. Node runs the
 * source, and the browser gets a route module in its place ({@link formatRoute}).
 *
 * The plugin transforms each TSX module of `pages/`. It sends each value that
 * the JSX gives to a component through the component events
 * (`debug/component-events.ts`, {@link labelPage}). It also lets the fields of a
 * playground set the props of its elements (`playground-source.ts`). In dev, an
 * edit to a source file of `ui` updates the API data of the open pages with no
 * reload.
 *
 * In dev, a page or a tab that is added, removed or renamed in `pages/`
 * changes the routes. React Router reads the routes only when the server
 * starts, so the plugin restarts the server, and the browser loads the page
 * again. An edit to a `page.ts` that changes only the name of a page
 * updates `virtual:docs/pages`.
 */
export function reactDocs(): Plugin {
	const docs = path.resolve(import.meta.dirname, '..')

	const ui = path.resolve(docs, '..', '..')

	const pages = path.join(docs, 'pages')

	const kit = path.join(docs, 'kit')

	const extractor = createApiWorker(ui)

	// Shiki highlights the examples in a thread (`highlight-worker.ts`). On the
	// main thread, the highlights of the docs held the client build. The pool
	// starts on the first highlight.
	let highlighter: Piscina<HighlightTask, ShikiHighlight> | undefined

	const highlight: Highlight = (code, lang, theme) => {
		highlighter ??= new Piscina({
			filename: new URL('./highlight-worker.ts', import.meta.url).href,
			name: 'run',
			minThreads: 1,
			maxThreads: 1,
			concurrentTasksPerWorker: TASKS_AHEAD,
		})

		return highlighter.run({ code, lang, theme })
	}

	// The API data of each barrel. The client build and the server build read
	// the same barrels, so the TypeScript server runs once for both.
	const barrels = new Map<string, Promise<BarrelApi>>()

	const readApi = (barrel: string) => getOrCompute(barrels, barrel, () => extractor.extract(barrel))

	/** Whether `file` is a source file of `ui`: TypeScript, outside the docs and the tests. */
	const isUiSource = (file: string) =>
		/^(?!.*\/__tests__\/).*\.tsx?$/.test(file) && !file.startsWith(docs)

	// The code of the examples of each folder. The client build and the server
	// build import the same examples, so each highlight runs once for both.
	const codes = new Map<string, Promise<Record<string, ExampleCode>>>()

	// The entries of the search. They read each page and the API data of each
	// barrel that a page shows, so an edit to either makes them stale.
	let search: Promise<SearchEntry[]> | undefined

	// The timer of the next load of the search in each environment ({@link staleSearch}).
	const searchReloads = new Map<string, ReturnType<typeof setTimeout>>()

	// The routes that the server started with ({@link formatRoutes}).
	let routes = ''

	// The data of `virtual:docs/pages` that each environment loaded last.
	const links = new Map<string, string>()

	/**
	 * The modules that an edit to a `page.ts` in `pages/` makes stale in
	 * `environment`: `virtual:docs/pages` when the links of the pages change.
	 * When the routes change, it restarts the server and gives `null`.
	 */
	async function staleLinks(
		environment: DevEnvironment,
		server: ViteDevServer,
	): Promise<EnvironmentModuleNode[] | null> {
		const found = await findPages(docs)

		const next = formatRoutes(found)

		if (next !== routes) {
			// The update runs in each environment, and the first one restarts the server.
			routes = next

			void server.restart()

			return null
		}

		const module = environment.moduleGraph.getModuleById(virtualId(PAGES))

		return module && links.get(environment.name) !== formatLinks(found) ? [module] : []
	}

	/**
	 * The modules that an edit to `file` in `pages/` makes stale: the code and
	 * the model of its folder, and the route module that reads them. For a
	 * `page.ts`, also the models of its tabs, which take its frame, and the links
	 * of the pages ({@link staleLinks}). It gives `null` when the server restarts.
	 */
	async function stalePage(
		file: string,
		environment: DevEnvironment,
		server: ViteDevServer,
	): Promise<EnvironmentModuleNode[] | null> {
		const isPage = path.basename(file) === 'page.ts'

		const links = isPage ? await staleLinks(environment, server) : []

		if (links === null) return null

		const directory = path.dirname(file)

		const folder = toPageFile(pages, directory)

		codes.delete(CODE + folder)

		const model = virtualId(PAGE + folder)

		const ids = [virtualId(CODE + folder), model, path.join(directory, 'page.ts')]

		const stale = [...environment.moduleGraph.idToModuleMap].filter(
			([id]) => ids.includes(id) || (isPage && id.startsWith(`${model}/`)),
		)

		return [...links, ...stale.map(([, module]) => module)]
	}

	/**
	 * Loads the search in `environment` again, when an edit to `file` makes it
	 * stale. An edit to a page or to a source of `ui` can change the entries.
	 *
	 * The entries read the API data of each barrel, so a new copy waits for each
	 * barrel. The module is thus not part of the update of the edit, which would
	 * wait for it too. It loads again in an update of its own, after the update
	 * of the edit, when no edit came for {@link SEARCH_RELOAD_DELAY} ms. A run of
	 * edits thus does not wait for the entries.
	 */
	function staleSearch(environment: DevEnvironment, file: string): void {
		const isPage = file.startsWith(pages)

		const isSource = isUiSource(file)

		if (!isPage && !isSource) return

		search = undefined

		const module = environment.moduleGraph.getModuleById(virtualId(SEARCH))

		if (!module) return

		clearTimeout(searchReloads.get(environment.name))

		const reload = setTimeout(() => void environment.reloadModule(module), SEARCH_RELOAD_DELAY)

		searchReloads.set(environment.name, reload)
	}

	return {
		name: 'vite-plugin-react-docs',
		// The transform reads the JSX of a page, so it runs before the JSX transform.
		enforce: 'pre',
		resolveId: {
			filter: { id: prefixRegex(VIRTUAL) },
			handler: virtualId,
		},
		load: {
			filter: { id: prefixRegex(`\0${VIRTUAL}`) },
			async handler(id) {
				const name = id.slice(1)

				if (name === PAGES) {
					const code = formatLinks(await findPages(docs))

					links.set(this.environment.name, code)

					return code
				}

				if (name === SEARCH) {
					search ??= collectEntries(docs, readApi)

					return data(await search)
				}

				if (name === SKELETONS) return formatSkeletons(ui)

				if (name.startsWith(API)) {
					const barrel = name.slice(API.length)

					return data(await readApi(barrel))
				}

				const parse: Parser = this.parse.bind(this)

				if (name.startsWith(PAGE)) {
					return data(await buildPage(name.slice(PAGE.length), { pages, parse, readApi }))
				}

				if (name.startsWith(CODE)) {
					const modules = await readModules(path.join(pages, name.slice(CODE.length)), parse)

					for (const { file } of modules.values()) this.addWatchFile(file)

					return data(await getOrCompute(codes, name, () => loadCodes(modules, highlight)))
				}

				return null
			},
		},
		transform: {
			filter: { id: prefixRegex(`${pages}/`) },
			async handler(code, id) {
				if (path.basename(id) === 'page.ts') {
					const route = await formatRoute(toPageFile(pages, path.dirname(id)), kit, {
						pages,
						parse: this.parse.bind(this),
					})

					// The route module is JSX in a `.ts` file, which Vite does not compile.
					// React Router gives Fast Refresh to a module that imports the
					// development runtime of JSX.
					const compiled = await transformWithOxc(route, `${id}x`, {
						jsx: { development: this.environment.mode === 'dev' },
					})

					return { code: compiled.code, map: null }
				}

				if (!id.endsWith('.tsx')) return null

				const program = this.parse(code, { lang: 'tsx' })

				const module = toCodeKey(id) === PLAYGROUND ? readModule(program, code, id) : undefined

				const result = labelPage(
					program,
					code,
					toPageFile(pages, id),
					module && readPlayground(module).inserts,
				)

				return result === undefined ? null : { code: result, map: null }
			},
		},
		async configureServer(server) {
			routes = formatRoutes(await findPages(docs))

			// As the server of the build does, the dev server answers the root path
			// with a redirect to the first page (`app/root-redirect.ts`).
			server.middlewares.use((request, response, next) => {
				const location = rootRedirect(request.url ?? '')

				if (location === undefined) return next()

				response.writeHead(302, { location }).end()
			})
		},
		async hotUpdate({ file, type, modules, server }) {
			const graph = this.environment.moduleGraph

			let stale: EnvironmentModuleNode[] = []

			if (file.startsWith(pages)) {
				const next = await stalePage(file, this.environment, server)

				if (next === null) return []

				stale = next
			} else if (isUiSource(file)) {
				barrels.clear()

				extractor.refresh({ file, type })

				// An edit to a barrel can add or remove a skeleton.
				const skeletons = isSkeletonBarrel(ui, file)

				// The model of a page reads the API data too.
				stale = [...graph.idToModuleMap.values()].filter(
					({ id }) =>
						id?.startsWith(virtualId(API)) ||
						id?.startsWith(virtualId(PAGE)) ||
						(skeletons && id === virtualId(SKELETONS)),
				)
			}

			staleSearch(this.environment, file)

			for (const module of stale) graph.invalidateModule(module)

			return stale.length > 0 ? [...modules, ...stale] : undefined
		},
		buildEnd() {
			extractor.close()

			void highlighter?.destroy()

			highlighter = undefined
		},
	}
}
