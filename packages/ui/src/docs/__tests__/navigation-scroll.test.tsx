import { act, render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { noop } from '../../utilities/noop.ts'
import { useNavigationScroll } from '../app/use-navigation-scroll.ts'

// A pick in the search closes the palette, and the palette gives the focus
// back to its opener, such as a button in the header. When the pick goes to
// an anchor, the focus goes to the anchor, so that the next Tab starts there
// and does not scroll the page back to the opener.

function Page() {
	useNavigationScroll('/button')

	return (
		<div>
			<button type="button">Search</button>
			<h2 id="disabled">
				<a href="#disabled">Disabled</a>
			</h2>
			<button type="button">
				<span id="api-Button">{'<Button />'}</span>
			</button>
		</div>
	)
}

function renderPage(path: string) {
	// jsdom does not scroll the window, and a move back restores the scroll.
	vi.spyOn(window, 'scrollTo').mockImplementation(noop)

	const router = createMemoryRouter([{ path: '/button', Component: Page }], {
		initialEntries: [path],
	})

	// The router adds a window "pagehide" listener, and its disposal removes it.
	onTestFinished(() => router.dispose())

	render(<RouterProvider router={router} />)

	screen.getByRole('button', { name: 'Search' }).focus()

	return router
}

// Gives the window the location of a load, as the hook reads the hash of the
// load from the window.
function loadHash(path: string) {
	const { href } = window.location

	window.history.replaceState(null, '', path)

	onTestFinished(() => window.history.replaceState(null, '', href))
}

function renderLoad(path: string) {
	const router = createMemoryRouter([{ path: '/button', Component: Page }], {
		initialEntries: [path],
	})

	onTestFinished(() => router.dispose())

	render(<RouterProvider router={router} />)
}

describe('useNavigationScroll', () => {
	it('focuses the link of a heading of the hash, without a second scroll', async () => {
		const router = renderPage('/button')

		const link = screen.getByRole('link', { name: 'Disabled' })

		const focus = vi.spyOn(link, 'focus')

		await act(() => router.navigate('#disabled'))

		expect(document.activeElement).toBe(link)

		expect(focus).toHaveBeenCalledWith({ preventScroll: true })
	})

	it('focuses the closest focusable ancestor of the element of the hash', async () => {
		const router = renderPage('/button')

		await act(() => router.navigate('#api-Button'))

		expect(document.activeElement).toBe(screen.getByRole('button', { name: '<Button />' }))
	})

	it('keeps the focus for a hash with no element', async () => {
		const router = renderPage('/button')

		await act(() => router.navigate('#missing'))

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search' }))
	})

	it('keeps the focus on a move back through the history', async () => {
		const router = renderPage('/button#disabled')

		await act(() => router.navigate('/button'))

		const search = screen.getByRole('button', { name: 'Search' })

		search.focus()

		await act(() => router.navigate(-1))

		expect(router.state.location.hash).toBe('#disabled')

		expect(document.activeElement).toBe(search)
	})

	it('keeps the focus at the load of a hash', () => {
		loadHash('/button#disabled')

		const before = document.activeElement

		renderLoad('/button#disabled')

		expect(document.activeElement).toBe(before)
	})

	// At a load of the server HTML, the browser and the initial scroll target
	// of the content (`root.tsx`) scroll the page to the hash. Here, jsdom
	// matches no element with `:target`, so the test gives the match.
	it('does not scroll at the load to the element that the browser targets', () => {
		loadHash('/button#disabled')

		const { matches } = Element.prototype

		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
			return selector === ':target' ? this.id === 'disabled' : matches.call(this, selector)
		})

		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		renderLoad('/button#disabled')

		expect(scroll).not.toHaveBeenCalled()
	})

	// The dev server renders the page in the browser after the browser looked
	// for the element of the hash, so the hook scrolls to it.
	it('scrolls at the load to the element of the hash that the browser did not target', () => {
		loadHash('/button#disabled')

		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		renderLoad('/button#disabled')

		expect(scroll.mock.contexts).toEqual([document.getElementById('disabled')])
	})

	// The hook keeps the scroll of each entry. Thus the browser must not move the
	// page on a move through the history before the shell shows the entry.
	it('takes the scroll restoration of the history from the browser', () => {
		history.scrollRestoration = 'auto'

		onTestFinished(() => {
			history.scrollRestoration = 'auto'
		})

		renderShell('/button')

		expect(history.scrollRestoration).toBe('manual')
	})

	it('restores the scroll of a page on a move back and forward through the history', async () => {
		const { page, router, scroll } = renderShell('/button')

		scroll(300)

		await act(() => router.navigate('/dialog'))

		expect(page.top).toBe(0)

		scroll(120)

		await act(() => router.navigate(-1))

		expect(page.top).toBe(300)

		await act(() => router.navigate(1))

		expect(page.top).toBe(120)
	})

	it('restores the scroll of an entry with a hash, not the element of the hash', async () => {
		const { page, intoView, router, scroll } = renderShell('/dialog')

		await act(() => router.navigate('/button#api-Button'))

		expect(intoView).toHaveBeenCalledOnce()

		scroll(900)

		await act(() => router.navigate('/select'))

		await act(() => router.navigate(-1))

		expect(page.top).toBe(900)

		expect(intoView).toHaveBeenCalledOnce()
	})

	it('restores the scroll of an entry of the same page', async () => {
		const { page, router, scroll } = renderShell('/button')

		scroll(200)

		await act(() => router.navigate('/button#api-Button'))

		scroll(900)

		await act(() => router.navigate(-1))

		expect(page.top).toBe(200)
	})

	it('restores the scroll of an entry that the reader did not scroll', async () => {
		const { page, router, scroll } = renderShell('/button')

		scroll(500)

		// A tab of the same page keeps the scroll, so the page gives no scroll event.
		await act(() => router.navigate('/button/examples'))

		await act(() => router.navigate('/dialog'))

		await act(() => router.navigate(-1))

		expect(page.top).toBe(500)
	})

	it('goes to the element of the hash on a move back to an entry before the load', async () => {
		const router = createMemoryRouter([{ path: '*', Component: Shell }], {
			initialEntries: ['/button#api-Button', '/dialog'],
		})

		onTestFinished(() => router.dispose())

		render(<RouterProvider router={router} />)

		const intoView = vi.spyOn(screen.getByText('<Button />'), 'scrollIntoView')

		await act(() => router.navigate(-1))

		expect(intoView).toHaveBeenCalledOnce()
	})
})

// The shell keeps one page for all pages, and the page is the path without its
// tab.
function Shell() {
	useNavigationScroll(useLocation().pathname.split('/').slice(0, 2).join('/'))

	return (
		<div>
			<span id="api-Button">{'<Button />'}</span>
		</div>
	)
}

function renderShell(path: string) {
	// jsdom does no layout, so a scroll of the page only sets its scroll.
	const page = { top: 0 }

	vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => page.top)

	vi.spyOn(window, 'scrollTo').mockImplementation(((_x: number, top: number) => {
		page.top = top
	}) as typeof window.scrollTo)

	const router = createMemoryRouter([{ path: '*', Component: Shell }], {
		initialEntries: [path],
	})

	onTestFinished(() => router.dispose())

	render(<RouterProvider router={router} />)

	const intoView = vi.spyOn(screen.getByText('<Button />'), 'scrollIntoView')

	const scroll = (top: number) => {
		page.top = top

		window.dispatchEvent(new Event('scroll'))
	}

	return { page, intoView, router, scroll }
}
