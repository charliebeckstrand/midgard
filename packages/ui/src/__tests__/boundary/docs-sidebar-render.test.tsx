// The sidebar imports the search button, which imports the virtual modules of
// the docs plugin. This program does not hold src/docs, so it takes their types here.
/// <reference path="../../docs/virtual.d.ts" />

import { act, render } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { useRailMode } from '../../docs/app/index-rail/use-rail-mode.ts'
import { DocsSidebar } from '../../docs/app/sidebar.tsx'
import type { PageLink } from '../../docs/plugin/pages.ts'
import { DocsSearch } from '../../docs/search/ui/search-provider.tsx'
import { UIProvider } from '../../providers/ui'

/**
 * A move to a hash of the same page does not render the docs sidebar again.
 * Only the part that closes the drawer reads the location. The drawer test
 * (`sidebar-offcanvas.test.tsx`) holds that the move still closes the drawer.
 *
 * The suite counts the calls of `useRailMode`, which the sidebar calls one
 * time in each render. The count needs a module mock, so this suite sits in
 * `boundary/`.
 */
vi.mock('../../docs/app/index-rail/use-rail-mode.ts', async (importActual) => {
	const actual = await importActual<typeof import('../../docs/app/index-rail/use-rail-mode.ts')>()

	return { ...actual, useRailMode: vi.fn(actual.useRailMode) }
})

const PAGES: PageLink[] = [
	{ category: 'components', name: 'Button', path: '/button', tabs: [] },
	{ category: 'components', name: 'Select', path: '/select', tabs: [] },
]

describe('docs sidebar renders', () => {
	it('renders no sidebar for a move to a hash of the same page', async () => {
		const router = createMemoryRouter(
			[
				{
					path: '*',
					element: (
						<UIProvider pathname="/button">
							<DocsSearch>
								<DocsSidebar pages={PAGES} />
							</DocsSearch>
						</UIProvider>
					),
				},
			],
			{ initialEntries: ['/button'] },
		)

		onTestFinished(() => router.dispose())

		render(<RouterProvider router={router} />)

		vi.mocked(useRailMode).mockClear()

		await act(() => router.navigate('/button#api'))

		expect(vi.mocked(useRailMode)).not.toHaveBeenCalled()
	})
})
