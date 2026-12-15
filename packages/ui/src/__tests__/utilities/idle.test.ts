// @vitest-environment jsdom
// The fallback reads the timers of the window.
import { describe, expect, vi } from 'vitest'
import { cancelIdle, requestIdle } from '../../utilities/idle'
import { it } from '../helpers/fake-clock'

describe('requestIdle', () => {
	it('calls the callback one time after the fallback delay where the browser has no idle callback', async ({
		clock,
	}) => {
		vi.stubGlobal('requestIdleCallback', undefined)

		const callback = vi.fn()

		requestIdle(callback, 200)

		await clock.advance(199)

		expect(callback).not.toHaveBeenCalled()

		await clock.advance(1000)

		expect(callback).toHaveBeenCalledTimes(1)
	})

	it('cancels a fallback callback', async ({ clock }) => {
		vi.stubGlobal('requestIdleCallback', undefined)

		vi.stubGlobal('cancelIdleCallback', undefined)

		const callback = vi.fn()

		cancelIdle(requestIdle(callback, 200))

		await clock.advance(1000)

		expect(callback).not.toHaveBeenCalled()
	})

	it('cancels an idle callback with the idle cancel of the browser', () => {
		const cancelIdleCallback = vi.fn()

		vi.stubGlobal(
			'requestIdleCallback',
			vi.fn(() => 7),
		)

		vi.stubGlobal('cancelIdleCallback', cancelIdleCallback)

		cancelIdle(requestIdle(() => {}, 200))

		expect(cancelIdleCallback).toHaveBeenCalledWith(7)
	})
})
