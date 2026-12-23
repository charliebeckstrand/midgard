// @vitest-environment jsdom
import { createElement, useEffect, useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Turnstile } from '../auth/turnstile'
import { renderKeptPage } from './helpers/kept-page'

// The script of Cloudflare is ready at once. As the script of Next does, it
// calls `onReady` one time for each mount, and not again when the page returns.
vi.mock('next/script', () => ({
	default: function Script({ onReady }: { onReady: () => void }) {
		const called = useRef(false)

		useEffect(() => {
			if (called.current) return

			called.current = true

			onReady()
		}, [onReady])

		return null
	},
}))

describe('Turnstile', () => {
	it('removes the widget and its token when the page hides, and makes a new one on a return', () => {
		const render = vi.fn(() => 'widget')

		const remove = vi.fn()

		vi.stubGlobal('turnstile', { render, remove })

		const onToken = vi.fn()

		const { leave, comeBack } = renderKeptPage(
			() => null,
			createElement(Turnstile, { siteKey: 'key', onToken }),
		)

		expect(render).toHaveBeenCalledOnce()

		leave()

		expect(remove).toHaveBeenCalledWith('widget')

		expect(onToken).toHaveBeenLastCalledWith(null)

		comeBack()

		expect(render).toHaveBeenCalledTimes(2)
	})
})
