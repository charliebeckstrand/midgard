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

/** Runs the script of the server markup, as the parser of a browser does, in a page that opened by `type`. */
function load(type: NavigationTimingType): void {
	vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
		{ type } as PerformanceNavigationTiming,
	])

	const listeners = new AbortController()

	onTestFinished(() => listeners.abort())

	const listen: typeof window.addEventListener = (name: string, listener: unknown) =>
		window.addEventListener(name, listener as EventListener, { signal: listeners.signal })

	new Function('addEventListener', serverBody().querySelector('script')?.text ?? '')(listen)
}

/** Leaves the page at the scroll `top`. */
function leave(top: number): void {
	vi.stubGlobal('scrollY', top)

	window.dispatchEvent(new Event('pagehide'))
}

describe('the scroll of a page that reloads', () => {
	const scrollTo = vi.fn()

	beforeEach(() => {
		vi.stubGlobal('scrollTo', scrollTo)
	})

	afterEach(() => {
		scrollTo.mockClear()

		sessionStorage.clear()

		history.replaceState(null, '', '/')
	})

	it('has its script after the page and before the end mark, so it runs before the first paint', () => {
		const names = Array.from(serverBody().children, (element) => element.localName)

		expect(names.slice(-2)).toEqual(['script', 'template'])
	})

	it('goes to the scroll that the page had', () => {
		load('navigate')

		leave(1234)

		load('reload')

		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 1234, behavior: 'instant' })
	})

	it.each(['navigate', 'back_forward'] as const)('stays with the browser on a %s', (type) => {
		load('navigate')

		leave(1234)

		load(type)

		expect(scrollTo).not.toHaveBeenCalled()
	})

	it('does not use the scroll of another page', () => {
		load('navigate')

		leave(1234)

		history.replaceState(null, '', '/other')

		load('reload')

		expect(scrollTo).not.toHaveBeenCalled()
	})

	it('uses a scroll for one load only', () => {
		load('navigate')

		leave(1234)

		load('navigate')

		load('reload')

		expect(scrollTo).not.toHaveBeenCalled()
	})

	it('does not keep the query of the address', () => {
		history.replaceState(null, '', '/?token=secret')

		load('navigate')

		leave(1234)

		expect(JSON.stringify({ ...sessionStorage })).not.toContain('secret')
	})
})
