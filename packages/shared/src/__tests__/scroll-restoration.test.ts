// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { AppProviders } from '../providers'

/** The body of a server page. */
function serverBody(): HTMLElement {
	const html = renderToString(createElement(AppProviders, null, createElement('main')))

	return new DOMParser().parseFromString(html, 'text/html').body
}

/** Runs the script of the server page, as the parser of a browser does. */
function load(): void {
	const listeners = new AbortController()

	onTestFinished(() => listeners.abort())

	const listen = (name: string, listener: EventListener) =>
		window.addEventListener(name, listener, { signal: listeners.signal })

	new Function('addEventListener', serverBody().querySelector('script')?.text ?? '')(listen)

	window.dispatchEvent(new Event('pageshow'))
}

/** Leaves the page at the scroll `top`. */
function leave(top: number): void {
	vi.stubGlobal('scrollY', top)

	window.dispatchEvent(new Event('pagehide'))
}

describe('ScrollRestoration in AppProviders', () => {
	const scrollTo = vi.fn()

	beforeEach(() => {
		vi.stubGlobal('scrollTo', scrollTo)
	})

	afterEach(() => {
		scrollTo.mockClear()

		history.replaceState(null, '')
	})

	it('runs after the page and before the end mark, so before the first paint', () => {
		const names = Array.from(serverBody().children, (element) => element.localName)

		expect(names.slice(-2)).toEqual(['script', 'template'])
	})

	it('goes to the scroll that the history entry had', () => {
		load()

		leave(1234)

		load()

		expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 1234)
	})

	it('does not scroll a new entry', () => {
		load()

		leave(1234)

		history.pushState(null, '')

		load()

		expect(scrollTo).not.toHaveBeenCalled()
	})

	it('does not use the scroll again after a page that ends with no `pagehide`', () => {
		load()

		leave(1234)

		load()

		load()

		expect(scrollTo).toHaveBeenCalledOnce()
	})

	it('keeps the state of the router', () => {
		history.replaceState({ router: 'tree' }, '')

		load()

		leave(1234)

		expect(history.state).toEqual({ router: 'tree', scroll: 1234 })
	})
})
