// @vitest-environment jsdom
// `hydrateServerRender` hydrates the server markup in a container on the body.
import { render, waitFor } from '@testing-library/react'
import { animate } from 'motion'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useLazyModule } from '../../hooks/use-lazy-module'
import { createLazyModule } from '../../utilities/lazy-module'
import { frames } from '../helpers/frames'
import { hydrateServerRender } from '../helpers/hydrate'

// The unit project shares one module registry across the cases of a worker. A
// load that a case starts and does not wait for must end in that case, or its
// readers render in a later case, outside `act` (`index.ts`).
describe('a load that a case does not wait for', { shuffle: false }, () => {
	const slow = createLazyModule(() => import('./slow-module'))

	/** Starts the load of the slow module when it mounts, and reads it. */
	function Reader() {
		return useLazyModule(slow, true)?.loaded ? 'loaded' : 'waiting'
	}

	// The root of `hydrate()` unmounts in the cleanup, before the wait of
	// `index.ts`. The load still ends in this case, and not in the next one.
	it('ends in its case, in act', () => {
		const { container } = hydrateServerRender(<Reader />)

		expect(container).toHaveTextContent('waiting')
	})

	it('ends before the next case', () => {
		expect(slow.read()?.loaded).toBe(true)
	})
})

/**
 * Puts the frame timer of jsdom on a fake clock. The case requests the first
 * frame on the real clock, so that frame runs. The frame that it requests goes
 * on the fake clock.
 */
async function takeFrameTimer(): Promise<void> {
	const first = new Promise<void>((resolve) => {
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {})

			resolve()
		})
	})

	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

	await first
}

// jsdom schedules each frame on the global `setTimeout`. Thus a frame that a
// case requests under a fake clock puts the frame timer on that clock. The
// setup runs the timers that are left before it removes the clock
// (`index.ts`), so jsdom schedules its next frame on the real clock.
describe('a frame timer that a fake clock takes', { shuffle: false }, () => {
	it('goes on the fake clock', async () => {
		await takeFrameTimer()

		expect(vi.getTimerCount()).toBe(1)
	})

	it('runs frames in the next case', async () => {
		await frames()

		expect(vi.isFakeTimers()).toBe(false)
	})
})

// The setup runs the timers that are left also when the unmount throws.
describe('an unmount that throws on the fake clock', { shuffle: false }, () => {
	/** Throws when it unmounts. */
	function Thrower() {
		useEffect(
			() => () => {
				throw new Error('unmount')
			},
			[],
		)

		return null
	}

	it.fails('fails its case in the setup', async () => {
		await takeFrameTimer()

		render(<Thrower />)

		expect(vi.getTimerCount()).toBe(1)
	})

	it('runs frames in the next case', async () => {
		await frames()

		expect(vi.isFakeTimers()).toBe(false)
	})
})

// A timer that repeats never ends, so the run of the timers fails its case.
// The setup removes the fake clock also then, and the next case is on the real
// clock.
describe('a timer that repeats on the fake clock', { shuffle: false }, () => {
	it.fails('fails its case in the setup', () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })

		setInterval(() => {}, 1000)

		expect(vi.getTimerCount()).toBe(1)
	})

	it('leaves the next case on the real clock', () => {
		expect(vi.isFakeTimers()).toBe(false)
	})
})

// A Motion animation does not stop when its case ends. It reads the real time,
// and jsdom runs its frames on the global timers. Thus, when a later case puts
// the frame timer on a fake clock, the run of the timers that are left would
// never end. The setup completes each animation that a case leaves
// (`mocks/motion.ts`), and the animation ends in its next frame.
describe('a Motion animation that a case leaves', { shuffle: false }, () => {
	let left: ReturnType<typeof animate> | undefined

	it('runs when its case ends', () => {
		left = animate(0, 1, { duration: 10 })

		expect(left.state).toBe('running')
	})

	it('ends before a later case runs the frames on a fake clock', async () => {
		await takeFrameTimer()

		vi.runAllTimers()

		expect(left?.state).toBe('finished')
	})
})

// A click on a link to a hash changes the URL of the window, which each file of
// the worker shares. The setup clears the hash (`index.ts`).
describe('a hash that a case leaves in the URL', { shuffle: false }, () => {
	it('is there when its case ends', async () => {
		const { getByRole } = render(<a href="#left">Left</a>)

		getByRole('link').click()

		await waitFor(() => expect(location.hash).toBe('#left'))
	})

	it('is gone in the next case', () => {
		expect(location.hash).toBe('')
	})
})
