// @vitest-environment node
import path from 'node:path'
import type { EnvironmentModuleNode, HotUpdateOptions, ViteDevServer } from 'vite'
import { describe, expect, it, vi } from 'vitest'
import { reactDocs } from '../plugin/index.ts'

// In dev, an edit makes stale each module that the docs plugin made from the
// file. No import joins the file to such a module, so Vite does not find them.

const docs = path.join(import.meta.dirname, '..')

const pages = path.join(docs, 'pages')

/** The modules of the dev server, by a short name. */
const MODULES = {
	links: '\0virtual:docs/pages',
	skeletons: '\0virtual:docs/skeletons',
	api: '\0virtual:docs/api/modules/form',
	route: path.join(pages, 'modules/form/page.ts'),
	model: '\0virtual:docs/page/modules/form',
	code: '\0virtual:docs/code/modules/form',
	tabRoute: path.join(pages, 'modules/form/filters/page.ts'),
	tabModel: '\0virtual:docs/page/modules/form/filters',
	other: '\0virtual:docs/page/components/button',
}

/** A dev server with {@link MODULES}, which `isStarted` with the pages of the docs. */
async function startServer({ isStarted = true } = {}) {
	const plugin = reactDocs()

	const restart = vi.fn(async () => {})

	const server = { middlewares: { use: () => {} }, restart } as unknown as ViteDevServer

	const idToModuleMap = new Map(
		Object.values(MODULES).map((id) => [id, { id } as EnvironmentModuleNode]),
	)

	const context = {
		environment: {
			name: 'client',
			mode: 'dev',
			moduleGraph: {
				idToModuleMap,
				getModuleById: (id: string) => idToModuleMap.get(id),
				invalidateModule: vi.fn(),
			},
		},
	}

	/** Calls the hook `name` of the plugin, as the server does. */
	const call = (name: 'configureServer' | 'hotUpdate' | 'load', argument: unknown) => {
		const hook = plugin[name] as unknown as { handler?: unknown }

		return ((hook.handler ?? hook) as (this: typeof context, argument: unknown) => unknown).call(
			context,
			argument,
		)
	}

	if (isStarted) await call('configureServer', server)

	return {
		restart,
		/** Loads the links of the pages, as the sidebar does. */
		loadLinks: () => call('load', MODULES.links),
		/** The names of the modules that an edit to `file` makes stale. */
		async edit(file: string): Promise<string[]> {
			const options = { file, type: 'update', modules: [], server }

			const stale = (await call('hotUpdate', options as unknown as HotUpdateOptions)) as
				| EnvironmentModuleNode[]
				| undefined

			const ids = new Set(stale?.map(({ id }) => id))

			return Object.entries(MODULES).flatMap(([name, id]) => (ids.has(id) ? [name] : []))
		},
	}
}

describe('an edit in the dev server', () => {
	it('of an example updates the code, the model, and the route of its folder', async () => {
		const { edit } = await startServer()

		expect(await edit(path.join(pages, 'modules/form/validation.tsx'))).toEqual([
			'route',
			'model',
			'code',
		])
	})

	it('of a page also updates the models of its tabs, and the links when a name changed', async () => {
		const { edit, loadLinks } = await startServer()

		expect(await edit(MODULES.route)).toEqual(['links', 'route', 'model', 'code', 'tabModel'])

		await loadLinks()

		expect(await edit(MODULES.route)).toEqual(['route', 'model', 'code', 'tabModel'])
	})

	it('of a source of ui updates the API data and each model', async () => {
		const { edit } = await startServer()

		const source = path.join(docs, '../components/button')

		expect(await edit(path.join(source, 'button.tsx'))).toEqual([
			'api',
			'model',
			'tabModel',
			'other',
		])

		// A barrel can add a skeleton.
		expect(await edit(path.join(source, 'index.ts'))).toContain('skeletons')
	})

	it('restarts the server when the pages are not the pages that it started with', async () => {
		const { edit, restart } = await startServer({ isStarted: false })

		expect(await edit(MODULES.route)).toEqual([])

		expect(restart).toHaveBeenCalledOnce()
	})
})
