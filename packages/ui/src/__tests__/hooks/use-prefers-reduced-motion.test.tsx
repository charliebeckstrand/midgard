import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import { attach, stubMatchMedia } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

/** Records each value that a render reads. */
function Probe({ seen }: { seen?: boolean[] }) {
	const reduced = usePrefersReducedMotion()

	seen?.push(reduced)

	return null
}

describe('usePrefersReducedMotion', () => {
	it('is false on the server', () => {
		const seen: boolean[] = []

		renderToString(<Probe seen={seen} />)

		expect(seen).toEqual([false])
	})

	it('does not render again after the hydration when the platform asks for no reduced motion', () => {
		stubMatchMedia(() => false)

		const container = attach(serverMarkup(<Probe />))

		const seen: boolean[] = []

		const { onRecoverableError } = hydrate(container, <Probe seen={seen} />)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(seen).toEqual([false])
	})

	it('is false in the hydration render, and true after it, when the platform asks for reduced motion', () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		const container = attach(serverMarkup(<Probe />))

		const seen: boolean[] = []

		const { onRecoverableError } = hydrate(container, <Probe seen={seen} />)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(seen).toEqual([false, true])
	})
})
