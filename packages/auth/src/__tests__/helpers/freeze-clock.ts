import { onTestFinished, vi } from 'vitest'

/**
 * Stops the clock that `signRequest` reads (`performance`) at `seconds` past the
 * epoch, until the test ends.
 */
export function freezeClock(seconds: number) {
	const origin = vi.spyOn(performance, 'timeOrigin', 'get').mockReturnValue(seconds * 1000)

	const now = vi.spyOn(performance, 'now').mockReturnValue(0)

	onTestFinished(() => {
		origin.mockRestore()

		now.mockRestore()
	})
}
