// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { createElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../providers'

const open = () => render(createElement(AppProviders, null, createElement('main')))

const leave = () => window.dispatchEvent(new Event('pagehide'))

describe('useScrollToTop in AppProviders', () => {
	// jsdom has no Navigation API and no `scrollRestoration`.
	const navigation = new EventTarget()

	const navigate = (navigationType: NavigationType) =>
		navigation.dispatchEvent(Object.assign(new Event('navigate'), { navigationType }))

	beforeEach(() => {
		vi.stubGlobal('navigation', navigation)

		vi.stubGlobal('history', Object.assign(window.history, { scrollRestoration: 'auto' }))
	})

	it('turns off the restoration of the scroll when the reader leaves the document', () => {
		open()

		expect(history.scrollRestoration).toBe('auto')

		leave()

		expect(history.scrollRestoration).toBe('manual')
	})

	it.each([
		['push', 'auto'],
		['traverse', 'auto'],
		['replace', 'manual'],
	] as const)('after the page loads again, a %s in the app makes it %s', (type, mode) => {
		history.scrollRestoration = 'manual'

		open()

		navigate(type)

		expect(history.scrollRestoration).toBe(mode)
	})

	it('leaves the scroll to a browser with no Navigation API', () => {
		vi.unstubAllGlobals()

		history.scrollRestoration = 'auto'

		open()

		leave()

		expect(history.scrollRestoration).toBe('auto')
	})

	it('has no listener after the app unmounts', () => {
		open().unmount()

		leave()

		expect(history.scrollRestoration).toBe('auto')

		history.scrollRestoration = 'manual'

		navigate('push')

		expect(history.scrollRestoration).toBe('manual')
	})
})
