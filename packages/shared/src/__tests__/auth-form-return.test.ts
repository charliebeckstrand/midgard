// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import type { ActivityProps, ReactNode } from 'react'
import { Activity, createElement, useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Turnstile } from '../auth/turnstile'
import { useLeaving } from '../auth/use-leaving'

// The script of Cloudflare is ready at once, as on a page that loaded it before.
vi.mock('next/script', () => ({
	default: function Script({ onReady }: { onReady: () => void }) {
		useEffect(() => onReady(), [onReady])

		return null
	},
}))

// Renders `hook` in a page that Next keeps, as Cache Components does, and gives
// the functions that leave the page and return to it.
function setup<Value>(hook: () => Value, children?: ReactNode) {
	let mode: 'visible' | 'hidden' = 'visible'

	const { result, rerender } = renderHook(hook, {
		wrapper: (props) =>
			// The later arguments give the children, which the props type requires.
			createElement(Activity, { mode } as ActivityProps, props.children, children),
	})

	const show = (next: typeof mode) => {
		mode = next

		rerender()
	}

	return { result, leave: () => show('hidden'), comeBack: () => show('visible') }
}

describe('useLeaving', () => {
	it('holds the form until the page hides, and frees it for a return', () => {
		const { result, leave, comeBack } = setup(useLeaving)

		const go = vi.fn()

		act(() => result.current[1](go))

		expect(go).toHaveBeenCalledOnce()

		expect(result.current[0]).toBe(true)

		leave()

		comeBack()

		expect(result.current[0]).toBe(false)
	})
})

describe('Turnstile', () => {
	it('removes the widget and its token when the page hides, and makes a new one on a return', () => {
		const render = vi.fn((_container: HTMLElement, _options: { sitekey: string }) => 'widget')

		const remove = vi.fn()

		vi.stubGlobal('turnstile', { render, remove })

		const onToken = vi.fn()

		const { leave, comeBack } = setup(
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
