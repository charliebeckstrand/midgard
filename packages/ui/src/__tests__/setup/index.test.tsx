// @vitest-environment jsdom
// `hydrateServerRender` hydrates the server markup in a container on the body.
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

// jsdom schedules each frame on the global `setTimeout`, so a frame that a
// case requests under a fake clock puts the frame timer of the shared window
// on that clock. The restore after the case removes the clock, and the setup
// then gives the window a new scheduler (`restartRendering`).
describe('a frame timer that a fake clock takes', { shuffle: false }, () => {
	it('goes on the fake clock', async () => {
		// Requested on the real clock, so the first frame runs on it.
		const first = new Promise<void>((resolve) => {
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {})

				resolve()
			})
		})

		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

		await first

		expect(vi.getTimerCount()).toBe(1)
	})

	it('runs frames in the next case', async () => {
		await frames()

		expect(vi.isFakeTimers()).toBe(false)
	})
})
