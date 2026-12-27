// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The setup gives each jsdom suite a double, so the test loads the real clock.
const { afterPaint } = await vi.importActual<typeof import('../../utilities/motion-clock')>(
	'../../utilities/motion-clock',
)

describe('afterPaint', () => {
	let callbacks: Map<number, () => void>

	/** Runs the callbacks of one frame. A callback that they request is in the next frame. */
	function runFrame() {
		const due = [...callbacks.values()]

		callbacks.clear()

		for (const callback of due) callback()
	}

	beforeEach(() => {
		let id = 0

		callbacks = new Map()

		vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
			id += 1

			callbacks.set(id, callback)

			return id
		})

		vi.stubGlobal('cancelAnimationFrame', (handle: number) => callbacks.delete(handle))
	})

	it('runs in the frame after the one that paints the changes', () => {
		const run = vi.fn()

		afterPaint(run)

		runFrame()

		expect(run).not.toHaveBeenCalled()

		runFrame()

		expect(run).toHaveBeenCalledOnce()
	})

	it.each([0, 1])('does not run when the wait ends after %i frames', (frames) => {
		const run = vi.fn()

		const stop = afterPaint(run)

		for (let frame = 0; frame < frames; frame++) runFrame()

		stop()

		expect(callbacks.size).toBe(0)

		expect(run).not.toHaveBeenCalled()
	})
})
