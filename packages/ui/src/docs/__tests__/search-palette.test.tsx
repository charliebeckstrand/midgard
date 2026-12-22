import { act, render } from '@testing-library/react'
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
// takes a locale that no other test uses, and with it an intl of its own.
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
