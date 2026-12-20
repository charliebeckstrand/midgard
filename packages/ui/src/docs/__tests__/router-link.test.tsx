import { act, fireEvent, render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter, createRoutesStub, useNavigate } from 'react-router'
import { describe, expect, onTestFinished, vi } from 'vitest'
import { it } from '../../__tests__/helpers/fake-clock'
import { NavigateContext, PageOpenContext } from '../app/context.ts'
import { RouterLink } from '../app/router-link.tsx'

// The docs link reads only the `navigate` of the shell, so a page switch does
// not render each item of the sidebar again. It must still follow the rules of
// the `Link` of React Router for a click.

function Shell() {
	return (
		<NavigateContext value={useNavigate()}>
			<RouterLink href="/menu">Menu</RouterLink>
			<RouterLink href="/button">Button</RouterLink>
			<RouterLink href="#disabled">Disabled</RouterLink>
			<RouterLink href="https://example.com">Example</RouterLink>
			<RouterLink href="/menu" target="_blank">
				Menu in a new tab
			</RouterLink>
		</NavigateContext>
	)
}

function renderShell(
	path: string,
	basename?: string,
	open: (page: string, go: () => void) => void = (_page, go) => go(),
) {
	const router = createMemoryRouter(
		[
			{ path: '/button', Component: Shell },
			{ path: '/menu', Component: Shell },
		],
		{ initialEntries: [path], basename },
	)

	// The router adds a window "pagehide" listener, and its disposal removes it.
	onTestFinished(() => router.dispose())

	render(
		<PageOpenContext value={open}>
			<RouterProvider router={router} />
		</PageOpenContext>,
	)

	return router
}

/**
 * Clicks a link, and gives `true` when the docs link handled the click. A
 * click that the link leaves to the browser stops at the document, as jsdom
 * cannot load another document.
 */
function click(name: string, init: MouseEventInit = {}): boolean {
	let handled = false

	document.addEventListener(
		'click',
		(event) => {
			handled = event.defaultPrevented

			event.preventDefault()
		},
		{ once: true },
	)

	fireEvent.click(screen.getByRole('link', { name }), { button: 0, ...init })

	return handled
}

describe('RouterLink', () => {
	it('goes to a page of the site through the router', () => {
		const router = renderShell('/button')

		expect(click('Menu')).toBe(true)

		expect(router.state.location.pathname).toBe('/menu')

		expect(router.state.historyAction).toBe('PUSH')
	})

	it('replaces the entry for a click on the current page', () => {
		const { href } = window.location

		window.history.replaceState(null, '', '/button')

		onTestFinished(() => window.history.replaceState(null, '', href))

		const router = renderShell('/button')

		expect(click('Button')).toBe(true)

		expect(router.state.historyAction).toBe('REPLACE')
	})

	it('replaces the entry for a click on the current page while the address holds a hash', () => {
		const { href } = window.location

		window.history.replaceState(null, '', '/button#disabled')

		onTestFinished(() => window.history.replaceState(null, '', href))

		const router = renderShell('/button#disabled')

		expect(click('Button')).toBe(true)

		expect(router.state.location).toMatchObject({ pathname: '/button', hash: '' })

		expect(router.state.historyAction).toBe('REPLACE')
	})

	it.each(['?debug', '?debug=true'])(
		'keeps %s on the next page, and replaces the entry for a click on the current page',
		(flag) => {
			const { href } = window.location

			window.history.replaceState(null, '', `/button${flag}`)

			onTestFinished(() => window.history.replaceState(null, '', href))

			const router = renderShell(`/button${flag}`)

			expect(click('Button')).toBe(true)

			expect(router.state.historyAction).toBe('REPLACE')

			expect(click('Menu')).toBe(true)

			expect(router.state.location).toMatchObject({ pathname: '/menu', search: flag })

			expect(router.state.historyAction).toBe('PUSH')
		},
	)

	it('goes to an element of the current page through the router', () => {
		const router = renderShell('/button')

		expect(click('Disabled')).toBe(true)

		expect(router.state.location).toMatchObject({ pathname: '/button', hash: '#disabled' })

		expect(router.state.historyAction).toBe('PUSH')
	})

	it('replaces the entry for a click on the element that the address names', () => {
		const { href } = window.location

		window.history.replaceState(null, '', '/button#disabled')

		onTestFinished(() => window.history.replaceState(null, '', href))

		const router = renderShell('/button#disabled')

		expect(click('Disabled')).toBe(true)

		expect(router.state.historyAction).toBe('REPLACE')
	})

	it.each(['?debug', '?variant=outline&size=lg'])(
		'keeps the search %s for an element of the current page',
		(search) => {
			const { href } = window.location

			window.history.replaceState(null, '', `/button${search}`)

			onTestFinished(() => window.history.replaceState(null, '', href))

			const router = renderShell(`/button${search}`)

			expect(click('Disabled')).toBe(true)

			expect(router.state.location).toMatchObject({
				pathname: '/button',
				search,
				hash: '#disabled',
			})
		},
	)

	it('leaves a modified click, another target, and another host to the browser', () => {
		const router = renderShell('/button')

		expect(click('Menu', { metaKey: true })).toBe(false)

		expect(click('Menu', { ctrlKey: true })).toBe(false)

		expect(click('Menu in a new tab')).toBe(false)

		expect(click('Example')).toBe(false)

		expect(router.state.location.pathname).toBe('/button')
	})
})

// The docs build can be for a path of a site other than the root, such as
// `/docs/` (`plugin/target.ts`). The href of a page holds no basename, as with the
// `to` of `Link`, and the anchor and the click add it.
describe('RouterLink under a basename', () => {
	it('gives the anchor of a page the basename, and leaves a hash and another host', () => {
		renderShell('/docs/button', '/docs/')

		const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href')

		expect(href('Menu')).toBe('/docs/menu')

		expect(href('Disabled')).toBe('#disabled')

		expect(href('Example')).toBe('https://example.com')
	})

	it('goes to a page under the basename through the router', () => {
		const router = renderShell('/docs/button', '/docs/')

		expect(click('Menu')).toBe(true)

		expect(router.state.location.pathname).toBe('/docs/menu')

		expect(router.state.historyAction).toBe('PUSH')
	})

	// The open of the shell loads the route modules before the router goes to
	// the page (`app/use-page-open.ts`).
	it('opens a page through the shell with the basename and `?debug`', async () => {
		const { href } = window.location

		window.history.replaceState(null, '', '/docs/button?debug')

		onTestFinished(() => window.history.replaceState(null, '', href))

		const open = vi.fn<(page: string, go: () => void) => void>()

		const router = renderShell('/docs/button?debug', '/docs/', open)

		expect(click('Menu')).toBe(true)

		expect(open).toHaveBeenCalledExactlyOnceWith('/docs/menu?debug', expect.any(Function))

		expect(router.state.location.pathname).toBe('/docs/button')

		await act(async () => open.mock.calls[0]?.[1]())

		expect(router.state.location).toMatchObject({ pathname: '/docs/menu', search: '?debug' })

		expect(click('Disabled')).toBe(true)

		expect(open).toHaveBeenCalledOnce()
	})

	it('replaces the entry for a click on the current page', () => {
		const { href } = window.location

		window.history.replaceState(null, '', '/docs/button')

		onTestFinished(() => window.history.replaceState(null, '', href))

		const router = renderShell('/docs/button', '/docs/')

		expect(click('Button')).toBe(true)

		expect(router.state.location.pathname).toBe('/docs/button')

		expect(router.state.historyAction).toBe('REPLACE')
	})
})

// The prefetch of the link reads the manifest of the framework
// (`app/use-page-code.ts`), which the routes stub gives. The stub names one
// module for each route.
describe('RouterLink prefetch', () => {
	function renderStub() {
		// The stub gives no handle to dispose its router, so the test removes the
		// window "pagehide" listener of the router itself.
		const listen = vi.spyOn(window, 'addEventListener')

		onTestFinished(() => {
			for (const [type, listener] of listen.mock.calls) {
				if (type === 'pagehide') window.removeEventListener(type, listener)
			}
		})

		const Stub = createRoutesStub([
			{ path: '/button', Component: Shell },
			{ path: '/menu', Component: Shell },
		])

		render(<Stub initialEntries={['/button']} />)
	}

	/**
	 * The count of the module preloads of the link in the document. The stub
	 * gives each route the module `build/stub-path-to-module.js`. The count
	 * ignores the resource hints that other files of the worker leave in the
	 * head. React keeps each hint of `preload` and `preloadModule` for the life of
	 * the page.
	 */
	function preloads(): number {
		return document.querySelectorAll(
			'link[rel="modulepreload"][href="build/stub-path-to-module.js"]',
		).length
	}

	it('loads the code of a page 100 ms after a hover, and removes the preload when the hover ends', async ({
		clock,
	}) => {
		renderStub()

		const link = screen.getByRole('link', { name: 'Menu' })

		fireEvent.mouseEnter(link)

		await clock.advance(99)

		expect(preloads()).toBe(0)

		await clock.advance(1)

		expect(preloads()).toBe(1)

		fireEvent.mouseLeave(link)

		expect(preloads()).toBe(0)
	})

	// A touch screen gives no hover, and the click comes when the finger lifts.
	it('loads the code of a page at a press with no delay, and removes the preload when the press becomes a scroll', () => {
		renderStub()

		const link = screen.getByRole('link', { name: 'Menu' })

		fireEvent.pointerDown(link, { pointerType: 'touch' })

		expect(preloads()).toBe(1)

		fireEvent.pointerCancel(link, { pointerType: 'touch' })

		expect(preloads()).toBe(0)
	})

	// Only a page has code to load, so a hash and another host start no delay.
	it('starts no prefetch for a hash or another host', async ({ clock }) => {
		renderStub()

		const timers = vi.getTimerCount()

		for (const name of ['Disabled', 'Example']) {
			const link = screen.getByRole('link', { name })

			fireEvent.pointerDown(link, { pointerType: 'touch' })

			fireEvent.mouseEnter(link)

			fireEvent.focus(link)
		}

		expect(vi.getTimerCount()).toBe(timers)

		await clock.advance(100)

		expect(preloads()).toBe(0)
	})
})
