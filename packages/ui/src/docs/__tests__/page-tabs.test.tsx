import { act, fireEvent, screen } from '@testing-library/react'
import type { UNSAFE_AssetsManifest } from 'react-router'
import { UNSAFE_FrameworkContext } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { PageOpenContext } from '../app/context.ts'
import { PageTabs } from '../kit/page-tabs.tsx'
import { renderShell } from './helpers/render-shell.tsx'

// A tab opens its page as a link does (`app/use-page-open.ts`), and a tab that
// the reader points at preloads the code of its page (`app/page-preload.tsx`).
// Both find the route of the tab from its URL, so the URL must hold the
// basename of the docs build.

/** The module of the route of the second tab. */
const DOTS_MODULE = '/page-tabs-dots.js'

/** A manifest that names only the route of the second tab. */
const manifest: UNSAFE_AssetsManifest = {
	entry: { imports: [], module: '' },
	routes: {
		dots: {
			id: 'dots',
			parentId: '/loading',
			path: 'dots',
			module: DOTS_MODULE,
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

/** Renders the tabs of the Loading page under the basename `/docs/`, with `open` as the open of the shell. */
function renderTabs(open: (page: string, go: () => void) => void) {
	function Loading() {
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
					<PageTabs tabs={['Spinner', 'Dots']}>
						<p>Spinner tab</p>
					</PageTabs>
				</PageOpenContext>
			</UNSAFE_FrameworkContext>
		)
	}

	return renderShell('/docs/loading', {
		basename: '/docs/',
		children: [
			{
				id: '/loading',
				path: 'loading',
				Component: Loading,
				children: [{ id: 'dots', path: 'dots', Component: () => <p>Dots tab</p> }],
			},
		],
	})
}

describe('PageTabs', () => {
	it('opens the page of a tab at its URL under the basename', async () => {
		const open = vi.fn<(page: string, go: () => void) => void>()

		const router = renderTabs(open)

		fireEvent.click(screen.getByRole('tab', { name: 'Dots' }))

		expect(open).toHaveBeenCalledExactlyOnceWith('/docs/loading/dots', expect.any(Function))

		await act(async () => open.mock.calls[0]?.[1]())

		expect(router.state.location.pathname).toBe('/docs/loading/dots')
	})

	it('preloads the code of a tab that the reader points at', () => {
		renderTabs((_page, go) => go())

		expect(document.querySelector(`link[rel="modulepreload"][href="${DOTS_MODULE}"]`)).toBeNull()

		fireEvent.pointerEnter(screen.getByRole('tab', { name: 'Dots' }))

		expect(
			document.querySelector(`link[rel="modulepreload"][href="${DOTS_MODULE}"]`),
		).not.toBeNull()
	})
})
