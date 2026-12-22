import { act, render, screen } from '@testing-library/react'
import MiniSearch from 'minisearch'
import type { UNSAFE_AssetsManifest } from 'react-router'
import { RouterProvider, UNSAFE_FrameworkContext, createMemoryRouter } from 'react-router'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { it as clockIt } from '../../__tests__/helpers/fake-clock'
import { stubIdle } from '../../__tests__/helpers/stub-idle.ts'
import { PREFETCH_SETTLE, SearchPalette } from '../search/ui/search-palette.tsx'
import { DocsSearch } from '../search/ui/search-provider.tsx'

// The dialog of the palette removes the results on a close. The index of the
// entries stays in the module, so a new open does not make it again.

function Palette({ open }: { open: boolean }) {
	return <SearchPalette open={open} onOpenChange={() => {}} query="" onQueryChange={() => {}} />
}

describe('the index of the docs search', () => {
	it('comes in idle time after the open, at most one time', async () => {
		const { request, run } = stubIdle()

		const addAll = vi.spyOn(MiniSearch.prototype, 'addAll')

		const { rerender } = render(<Palette open />)

		// An empty query has no results, so the open does not wait for the index.
		expect(addAll).not.toHaveBeenCalled()

		expect(request).toHaveBeenCalledOnce()

		act(run)

		// Another file of the worker can open the palette first, and thus make the
		// index before this test.
		const first = addAll.mock.calls.length

		expect(first).toBeLessThanOrEqual(1)

		for (const open of [false, true, false, true]) {
			await act(async () => rerender(<Palette open={open} />))

			act(run)
		}

		expect(addAll).toHaveBeenCalledTimes(first)
	})
})

describe('the results of the docs search', () => {
	it('come for an open with a query, and not only those that the palette preloads', async () => {
		stubIdle()

		// The palette moves its virtual highlight to the first result after the render.
		await act(async () =>
			render(
				<DocsSearch>
					<SearchPalette open onOpenChange={() => {}} query="button" onQueryChange={() => {}} />
				</DocsSearch>,
			),
		)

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
