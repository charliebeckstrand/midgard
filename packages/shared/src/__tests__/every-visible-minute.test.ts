// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { everyVisibleMinute } from '../refresh/every-visible-minute'

const MINUTE = 60_000

beforeEach(() => {
	vi.useFakeTimers()
})

afterEach(() => {
	vi.useRealTimers()
})

function setup() {
	const run = vi.fn()

	const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')

	const stop = everyVisibleMinute(run)

	onTestFinished(stop)

	const show = (state: DocumentVisibilityState) => {
		visibility.mockReturnValue(state)

		document.dispatchEvent(new Event('visibilitychange'))
	}

	return { run, stop, show }
}

describe('everyVisibleMinute', () => {
	it('runs at once when the tab comes back after a minute, and then each minute', () => {
		const { run, show } = setup()

		show('hidden')

		vi.advanceTimersByTime(MINUTE * 1.5)

		expect(run).not.toHaveBeenCalled()

		show('visible')

		expect(run).toHaveBeenCalledTimes(1)

		vi.advanceTimersByTime(MINUTE - 1)

		expect(run).toHaveBeenCalledTimes(1)

		vi.advanceTimersByTime(1)

		expect(run).toHaveBeenCalledTimes(2)
	})

	it('runs on a return after the browser stopped the timers', () => {
		const { run, show } = setup()

		show('hidden')

		// The clock moves, and no timer runs.
		vi.setSystemTime(Date.now() + MINUTE)

		show('visible')

		expect(run).toHaveBeenCalledTimes(1)
	})

	it('keeps its minute when the tab comes back sooner', () => {
		const { run, show } = setup()

		vi.advanceTimersByTime(MINUTE)

		show('hidden')

		vi.advanceTimersByTime(MINUTE / 2)

		show('visible')

		expect(run).toHaveBeenCalledTimes(1)

		vi.advanceTimersByTime(MINUTE / 2)

		expect(run).toHaveBeenCalledTimes(2)
	})

	it('stops', () => {
		const { run, stop, show } = setup()

		stop()

		vi.advanceTimersByTime(MINUTE)

		show('visible')

		expect(run).not.toHaveBeenCalled()
	})
})
