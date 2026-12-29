// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { createElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../providers'

/** Renders the app in a document that is still loading, or not. */
function open(readyState: DocumentReadyState = 'complete') {
	vi.spyOn(document, 'readyState', 'get').mockReturnValue(readyState)

	return render(createElement(AppProviders, null, createElement('main')))
}

describe('the scroll of a page that reloads', () => {
	beforeEach(() => {
		// jsdom has no `scrollRestoration`.
		vi.stubGlobal('history', Object.assign(window.history, { scrollRestoration: 'auto' }))
	})

	it('is not restored by the browser once the reader leaves the page', () => {
		open()

		expect(history.scrollRestoration).toBe('auto')

		window.dispatchEvent(new Event('pagehide'))

		expect(history.scrollRestoration).toBe('manual')
	})

	it.each(['pointerdown', 'keydown'])('is that of the browser again after a %s', (press) => {
		history.scrollRestoration = 'manual'

		open()

		expect(history.scrollRestoration).toBe('manual')

		document.body.dispatchEvent(new Event(press))

		expect(history.scrollRestoration).toBe('auto')
	})

	it('stays off for a press before the load ends', () => {
		history.scrollRestoration = 'manual'

		open('interactive')

		document.body.dispatchEvent(new Event('pointerdown'))

		expect(history.scrollRestoration).toBe('manual')

		window.dispatchEvent(new Event('load'))

		document.body.dispatchEvent(new Event('pointerdown'))

		expect(history.scrollRestoration).toBe('auto')
	})

	it.each([
		[true, 'auto'],
		[false, 'manual'],
	])('with a page from the back-forward cache %s, is %s', (persisted, mode) => {
		open()

		window.dispatchEvent(new Event('pagehide'))

		window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))

		expect(history.scrollRestoration).toBe(mode)
	})

	it('has no listener after the app unmounts', () => {
		open().unmount()

		window.dispatchEvent(new Event('pagehide'))

		expect(history.scrollRestoration).toBe('auto')
	})
})
