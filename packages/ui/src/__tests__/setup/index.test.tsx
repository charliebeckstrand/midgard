// @vitest-environment jsdom
// `hydrateServerRender` hydrates the server markup in a container on the body.
import { describe, expect, it } from 'vitest'
import { useLazyModule } from '../../hooks/use-lazy-module'
import { createLazyModule } from '../../utilities/lazy-module'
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

	// A root of `hydrate()` stays mounted until the case finishes, after each
	// `afterEach`. The load then renders in it, and the console guard fails the
	// case on a render outside `act`.
	it('ends in its case, in act', () => {
		const { container } = hydrateServerRender(<Reader />)

		expect(container).toHaveTextContent('waiting')
	})

	it('ends before the next case', () => {
		expect(slow.read()?.loaded).toBe(true)
	})
})
