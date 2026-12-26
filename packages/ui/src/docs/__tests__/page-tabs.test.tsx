import { act, fireEvent, screen } from '@testing-library/react'
import type { UNSAFE_AssetsManifest } from 'react-router'
import { UNSAFE_FrameworkContext } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { PageOpenContext } from '../app/context.ts'
import { PageTabs } from '../kit/page-tabs.tsx'
import { renderShell } from './helpers/render-shell.tsx'

// The provider of the search loads the palette 1 s after its mount. This import
// loads it at collection, so a slow case does not wait for it
// (`preload-boundary.test.ts`).
import '../search/ui/search-palette.tsx'

// A tab opens its page as a link does (`app/use-page-open.ts`), and a tab that
// the reader points at preloads the code of its page (`app/page-preload.tsx`).
// Both find the route of the tab from its URL, so the URL must hold the
// basename of the docs build.

/** The module of the route of the second tab. */
const GAUGE_MODULE = '/page-tabs-gauge.js'

/** A manifest that names only the route of the second tab. */
const manifest: UNSAFE_AssetsManifest = {
	entry: { imports: [], module: '' },
	routes: {
		gauge: {
			id: 'gauge',
			parentId: '/progress',
			path: 'gauge',
			module: GAUGE_MODULE,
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

/** Renders the tabs of the Progress page under the basename `/docs/`, with `open` as the open of the shell. */
function renderTabs(open: (page: string, go: () => void) => void) {
	function Progress() {
		return (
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
				<PageOpenContext value={open}>
					<PageTabs tabs={['Bar', 'Gauge']}>
						<p>Bar tab</p>
					</PageTabs>
				</PageOpenContext>
			</UNSAFE_FrameworkContext>
		)
	}

	return renderShell('/docs/progress', {
		basename: '/docs/',
		children: [
			{
				id: '/progress',
				path: 'progress',
				Component: Progress,
				children: [{ id: 'gauge', path: 'gauge', Component: () => <p>Gauge tab</p> }],
			},
		],
	})
}

describe('PageTabs', () => {
	it('opens the page of a tab at its URL under the basename', async () => {
		const open = vi.fn<(page: string, go: () => void) => void>()

		const router = renderTabs(open)

		fireEvent.click(screen.getByRole('tab', { name: 'Gauge' }))

		expect(open).toHaveBeenCalledExactlyOnceWith('/docs/progress/gauge', expect.any(Function))

		await act(async () => open.mock.calls[0]?.[1]())

		expect(router.state.location.pathname).toBe('/docs/progress/gauge')
	})

	it('preloads the code of a tab that the reader points at', () => {
		renderTabs((_page, go) => go())

		expect(document.querySelector(`link[rel="modulepreload"][href="${GAUGE_MODULE}"]`)).toBeNull()

		fireEvent.pointerEnter(screen.getByRole('tab', { name: 'Gauge' }))

		expect(
			document.querySelector(`link[rel="modulepreload"][href="${GAUGE_MODULE}"]`),
		).not.toBeNull()
	})
})
