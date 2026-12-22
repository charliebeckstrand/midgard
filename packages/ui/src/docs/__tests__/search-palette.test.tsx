import { act, render, screen } from '@testing-library/react'
import MiniSearch from 'minisearch'
import type { UNSAFE_AssetsManifest } from 'react-router'
import { RouterProvider, UNSAFE_FrameworkContext, createMemoryRouter } from 'react-router'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { it as clockIt } from '../../__tests__/helpers/fake-clock'
import { stubIdle } from '../../__tests__/helpers/stub-idle.ts'
import { LocaleProvider } from '../../providers/locale'
import { PREFETCH_SETTLE, SearchPalette } from '../search/ui/search-palette.tsx'
import { DocsSearch } from '../search/ui/search-provider.tsx'

// The dialog of the palette removes the results on a close. The index of the
// entries stays in the module, so a new open does not make it again.

// Another file of the worker can make the index of a locale first. Thus each case
// takes a locale in which no other test opens the palette.
function Palette({ open, query = '', locale }: { open: boolean; query?: string; locale: string }) {
	return (
		<LocaleProvider locale={locale}>
			<DocsSearch>
				<SearchPalette open={open} onOpenChange={() => {}} query={query} onQueryChange={() => {}} />
			</DocsSearch>
		</LocaleProvider>
	)
}

describe('the index of the docs search', () => {
	it('is made in idle time after the open, one time only', async () => {
		const { run } = stubIdle()

		const addAll = vi.spyOn(MiniSearch.prototype, 'addAll')

		const { rerender } = render(<Palette open locale="en-GB" />)

		// An empty query has no results, so the open does not wait for the index.
		expect(addAll).not.toHaveBeenCalled()

		act(run)

		expect(addAll).toHaveBeenCalledOnce()

		for (const open of [false, true, false, true]) {
			await act(async () => rerender(<Palette open={open} locale="en-GB" />))

			act(run)
		}

		expect(addAll).toHaveBeenCalledOnce()
	})

	it('is made at once for an open with a query', async () => {
		stubIdle()

		const addAll = vi.spyOn(MiniSearch.prototype, 'addAll')

		// The palette moves its virtual highlight to the first result after the render.
		await act(async () => render(<Palette open query="button" locale="en-CA" />))

		expect(addAll).toHaveBeenCalledOnce()
	})

	it.for([
		{ query: '', from: 'en-AU', to: 'en-NZ' },
		{ query: 'button', from: 'en-IE', to: 'en-ZA' },
	])('is made again for a new locale, with the query "$query"', async ({ query, from, to }) => {
		const { run } = stubIdle()

		const addAll = vi.spyOn(MiniSearch.prototype, 'addAll')

		const { rerender } = await act(async () => render(<Palette open query={query} locale={from} />))

		// With a query, the results make the index before the idle time.
		if (query === '') act(run)

		expect(addAll).toHaveBeenCalledOnce()

		await act(async () => rerender(<Palette open query={query} locale={to} />))

		if (query === '') act(run)

		expect(addAll).toHaveBeenCalledTimes(2)
	})
})

describe('the results of the docs search', () => {
	it('names the page of a tab with the tab', async () => {
		await act(async () => render(<Palette open query="grid sorting" locale="en-IN" />))

		expect(screen.getAllByRole('option')[0]).toHaveTextContent('Grid › Sorting')
	})

	it('shows each result, and not only the results that it preloads', async () => {
		await act(async () => render(<Palette open query="button" locale="en-SG" />))

		expect(screen.getAllByRole('option').length).toBeGreaterThan(3)
	})
})

// The palette preloads the code of the pages of its first results
// (`PrefetchResults`). The `href` of a result holds no basename, so the
// preload adds it, and the route of the page then matches under `/docs/`.
describe('the preload of the docs search', () => {
	/** The module of each page of the test: one route matches each path. */
	const PAGE_MODULE = '/search-palette-page.js'

	const manifest: UNSAFE_AssetsManifest = {
		entry: { imports: [], module: '' },
		routes: {
			page: {
				id: 'page',
				path: '*',
				module: PAGE_MODULE,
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
			},
		},
		url: '',
		version: '',
	}

	clockIt('preloads the pages of the first results under the basename', async ({ clock }) => {
		const router = createMemoryRouter(
			[
				{
					id: 'page',
					path: '*',
					element: (
						<DocsSearch>
							<SearchPalette open onOpenChange={() => {}} query="button" onQueryChange={() => {}} />
						</DocsSearch>
					),
				},
			],
			{ initialEntries: ['/docs/'], basename: '/docs/' },
		)

		onTestFinished(() => router.dispose())

		render(
			<UNSAFE_FrameworkContext
				value={{
					manifest,
					routeModules: {},
					future: {},
					ssr: false,
					isSpaMode: false,
					routeDiscovery: { mode: 'initial', manifestPath: '/__manifest' },
				}}
			>
				<RouterProvider router={router} />
			</UNSAFE_FrameworkContext>,
		)

		await clock.advance(PREFETCH_SETTLE)

		expect(
			document.querySelector(`link[rel="modulepreload"][href="${PAGE_MODULE}"]`),
		).not.toBeNull()
	})
})
