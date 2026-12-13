import { act, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { UNSAFE_AssetsManifest, UNSAFE_RouteModules } from 'react-router'
import { Outlet, RouterProvider, UNSAFE_FrameworkContext, createMemoryRouter } from 'react-router'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { PagePreload } from '../app/page-preload.tsx'
import { usePageOpen } from '../app/use-page-open.ts'

// The docs load the code of a page themselves (`app/use-page-code.ts`). React
// Router reloads the page when it cannot import a route module. A preload must
// not do that, and an open that fails must load the page that the reader
// chose. An open also preloads each chunk of the page before it imports the
// route modules.

/** A route module that a deploy deleted: its import always fails. */
const STALE = 'data:text/javascript,throw new Error()'

/** A route module that the browser has not loaded yet: its import works. */
const FRESH = 'data:text/javascript,export default null'

type EntryRoute = NonNullable<UNSAFE_AssetsManifest['routes'][string]>

/** A route of the manifest, with the fields that the tests do not use set to none. */
function entry(route: Pick<EntryRoute, 'id' | 'module'> & Partial<EntryRoute>): EntryRoute {
	return {
		hasAction: false,
		hasLoader: false,
		hasClientAction: false,
		hasClientLoader: false,
		hasClientMiddleware: false,
		hasErrorBoundary: false,
		clientActionModule: undefined,
		clientLoaderModule: undefined,
		clientMiddlewareModule: undefined,
		hydrateFallbackModule: undefined,
		...route,
	}
}

/** Replaces `location.assign` and `location.reload` with spies. */
function stubLocation() {
	const assign = vi.fn<(url: string) => void>()

	const reload = vi.fn<() => void>()

	vi.stubGlobal('location', { ...window.location, assign, reload })

	return { assign, reload }
}

/** The count of the module preloads in the document for `href`. */
function preloads(href: string): number {
	return document.querySelectorAll(`link[rel="modulepreload"][href="${href}"]`).length
}

/**
 * The manifest of a test: a home page whose module is loaded, a page whose
 * module a deploy deleted, and a next page whose module is not loaded yet. The
 * module of the page imports two chunks. React keeps each hint of
 * `preloadModule` for the life of the document, and the browser keeps each
 * module, so the files of each test have names of their own.
 */
function buildManifest(name: string) {
	const stale = `${STALE}//${name}`

	const fresh = `${FRESH}//${name}`

	const chunks = [`/${name}-chunk.js`, `/${name}-shared.js`]

	const manifest: UNSAFE_AssetsManifest = {
		entry: { imports: [], module: '' },
		routes: {
			root: entry({ id: 'root', path: '/', module: '/load-root.js' }),
			home: entry({ id: 'home', parentId: 'root', index: true, module: '/load-home.js' }),
			page: entry({ id: 'page', parentId: 'root', path: 'page', module: stale, imports: chunks }),
			next: entry({ id: 'next', parentId: 'root', path: 'next', module: fresh }),
		},
		url: '',
		version: '',
	}

	return { manifest, files: [stale, ...chunks], stale, fresh }
}

/**
 * Waits until the import of `module` settles, and then until each callback of
 * an earlier import of it has run. The browser imports a module one time, so
 * each import of it settles together.
 */
async function settle(module: string) {
	await import(/* @vite-ignore */ module).catch(() => {})

	await new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * Renders `children` in a router at `/docs/` and in the framework of
 * `manifest`, and gives the router.
 */
function renderInFramework(manifest: UNSAFE_AssetsManifest, children: ReactNode) {
	const routeModules: UNSAFE_RouteModules = {
		root: { default: Outlet },
		home: { default: () => null },
	}

	const router = createMemoryRouter(
		[
			{
				id: 'root',
				path: '/',
				element: children,
				children: [
					{ id: 'home', index: true, Component: () => null },
					{ id: 'page', path: 'page', Component: () => null },
					{ id: 'next', path: 'next', Component: () => null },
				],
			},
		],
		{ initialEntries: ['/docs/'], basename: '/docs' },
	)

	onTestFinished(() => router.dispose())

	render(
		<UNSAFE_FrameworkContext
			value={{
				manifest,
				routeModules,
				future: {},
				ssr: false,
				isSpaMode: false,
				routeDiscovery: { mode: 'initial', manifestPath: '/__manifest' },
			}}
		>
			<RouterProvider router={router} />
		</UNSAFE_FrameworkContext>,
	)

	return router
}

describe('PagePreload', () => {
	// A preload does not run the module, so a stale module cannot reload the page.
	it('preloads each file of a page whose module fails, and does not reload the page', async () => {
		const { assign, reload } = stubLocation()

		const { manifest, files, stale } = buildManifest('preload')

		renderInFramework(manifest, <PagePreload page="/docs/page" />)

		for (const file of files) expect(preloads(file)).toBe(1)

		await settle(stale)

		expect(reload).not.toHaveBeenCalled()

		expect(assign).not.toHaveBeenCalled()
	})

	it('preloads nothing for a URL outside the basename', () => {
		const { manifest, files } = buildManifest('outside')

		renderInFramework(manifest, <PagePreload page="/page" />)

		for (const file of files) expect(preloads(file)).toBe(0)
	})
})

describe('usePageOpen', () => {
	/** Renders a probe in the framework of `manifest`, and gives the open function of the probe. */
	function renderOpen(manifest: UNSAFE_AssetsManifest) {
		let open: ReturnType<typeof usePageOpen> | undefined

		function Probe() {
			open = usePageOpen()

			return null
		}

		const router = renderInFramework(manifest, <Probe />)

		if (!open) throw new Error('The probe did not render')

		return { open, router }
	}

	it('goes at once to a page whose route modules are loaded', () => {
		const { open } = renderOpen(buildManifest('loaded').manifest)

		const go = vi.fn<() => void>()

		open('/docs/', go)

		expect(go).toHaveBeenCalledOnce()
	})

	it('preloads each chunk first, and loads the document of a page whose module fails', async () => {
		const { assign, reload } = stubLocation()

		const { manifest, files } = buildManifest('open')

		const { open } = renderOpen(manifest)

		const go = vi.fn<() => void>()

		act(() => open('/docs/page?debug', go))

		// Each chunk loads at the same time as the module that imports it.
		for (const file of files) expect(preloads(file)).toBe(1)

		await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('/docs/page?debug'))

		expect(go).not.toHaveBeenCalled()

		expect(reload).not.toHaveBeenCalled()
	})

	it('does not go to a page after a later open', async () => {
		const { manifest, fresh } = buildManifest('later')

		const { open } = renderOpen(manifest)

		const next = vi.fn<() => void>()

		const home = vi.fn<() => void>()

		act(() => open('/docs/next', next))

		act(() => open('/docs/', home))

		expect(home).toHaveBeenCalledOnce()

		await settle(fresh)

		expect(next).not.toHaveBeenCalled()
	})

	it('does not load the document of a page after a navigation', async () => {
		const { assign } = stubLocation()

		const { manifest, stale } = buildManifest('moved')

		const { open, router } = renderOpen(manifest)

		const go = vi.fn<() => void>()

		act(() => open('/docs/page', go))

		await act(() => router.navigate('/next'))

		await settle(stale)

		expect(assign).not.toHaveBeenCalled()

		expect(go).not.toHaveBeenCalled()
	})
})
