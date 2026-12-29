// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { createElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../providers'

const open = () => render(createElement(AppProviders, null, createElement('main')))

const leave = (persisted: boolean) =>
	window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted }))

describe('useScrollToTop in AppProviders', () => {
	const scrollTo = vi.fn()

	beforeEach(() => {
		scrollTo.mockClear()

		vi.stubGlobal('scrollTo', scrollTo)
	})

	it('scrolls to the top only when the reader leaves the page', () => {
		open()

		expect(scrollTo).not.toHaveBeenCalled()

		leave(false)

		expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0)
	})

	it('keeps the scroll of a page that goes into the back-forward cache', () => {
		open()

		leave(true)

		expect(scrollTo).not.toHaveBeenCalled()
	})

	it('has no listener after the app unmounts', () => {
		open().unmount()

		leave(false)

		expect(scrollTo).not.toHaveBeenCalled()
	})
})
