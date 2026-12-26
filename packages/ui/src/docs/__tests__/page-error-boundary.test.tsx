import { act, render, screen } from '@testing-library/react'
import { Link } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ErrorBoundary as RootErrorBoundary } from '../app/root.tsx'
import Page, { ErrorBoundary as PageErrorBoundary } from '../app/routes/page.tsx'
import routes from '../app/routes.ts'
import { renderShell } from './helpers/render-shell.tsx'

// The provider of the search loads the palette 1 s after its mount. This import
// loads it at collection, so a slow case does not wait for it
// (`preload-boundary.test.ts`).
import '../search/ui/search-palette.tsx'

// A page that fails to render shows the error in place of the page only. The
// shell, with the sidebar and the header, stays, so the reader can open
// another page.

function Broken(): never {
	throw new Error('broken page')
}

function Healthy() {
	return <Link to="/broken">Open the broken page</Link>
}

describe('docs page error boundary', () => {
	it('shows the error of the shell under a heading of level 1', () => {
		render(<RootErrorBoundary />)

		expect(screen.getByRole('heading', { name: 'Could not load this page', level: 1 })).toBeTruthy()
	})

	it('holds each route of the docs in the layout route of the pages', () => {
		expect(routes).toHaveLength(1)

		expect(routes[0]).toMatchObject({ file: 'routes/page.tsx' })

		expect(routes[0]?.path).toBeUndefined()

		expect(routes[0]?.children?.length).toBeGreaterThan(2)
	})

	it('keeps the shell when a page throws, and a link clears the error', async () => {
		// React and the router write the caught error to the console.
		vi.spyOn(console, 'error').mockImplementation(() => {})

		const router = renderShell('/broken', {
			children: [
				{
					Component: Page,
					ErrorBoundary: PageErrorBoundary,
					children: [
						{ path: 'broken', Component: Broken },
						{ path: 'healthy', Component: Healthy },
					],
				},
			],
		})

		expect(screen.getByRole('heading', { name: 'Could not load this page', level: 2 })).toBeTruthy()

		expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0)

		expect(screen.getByRole('heading', { name: 'Page not found', level: 1 })).toBeTruthy()

		await act(() => router.navigate('/healthy'))

		expect(screen.queryByText('Could not load this page')).toBeNull()

		expect(screen.getByRole('link', { name: 'Open the broken page' })).toBeTruthy()
	})

	it('gives the title of a page with tabs that throws', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderShell('/loading', {
			children: [
				{
					Component: Page,
					ErrorBoundary: PageErrorBoundary,
					children: [{ id: '/loading', path: 'loading', Component: Broken }],
				},
			],
		})

		expect(screen.getByRole('heading', { name: 'Could not load this page', level: 2 })).toBeTruthy()

		expect(document.title).toBe('Loading · Docs')
	})
})
