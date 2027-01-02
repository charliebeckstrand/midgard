import { vi } from 'vitest'

/**
 * Runs part of a jsdom case on a fake `setTimeout`, and then puts the real one back. The case
 * moves the clock in `run`, and the page goes on in real time after it.
 *
 * @remarks
 * jsdom draws its frames on one `setTimeout`, and waits for it before it schedules the next.
 * When that timer is on a fake clock that goes away, no frame of the file runs again, and
 * nothing that Motion draws moves. A frame that waits on the real clock keeps jsdom off the fake
 * one. `run` must be synchronous, so that the real timer cannot fire before the fake clock goes.
 *
 * @param run - Starts the timers and moves the clock. It gives no promise.
 */
export function withFakeTimeouts(run: () => undefined): void {
	requestAnimationFrame(() => {})

	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

	try {
		run()
	} finally {
		vi.useRealTimers()
	}
}
