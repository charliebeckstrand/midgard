import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
	usePrefersReducedMotion,
	usePrefersReducedMotionReader,
} from '../../hooks/use-prefers-reduced-motion'
import { ReducedMotionContext } from '../../primitives/motion/context'
import { createFixedStore } from '../../utilities/emitter'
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

describe('usePrefersReducedMotionReader', () => {
	// An effect that lists the reader runs again when the setting changes.
	it('gives a new reader that reads a new Motion setting', () => {
		stubMatchMedia(() => false)

		const readers: (() => boolean)[] = []

		function Reader() {
			readers.push(usePrefersReducedMotionReader())

			return null
		}

		const tree = (reduced: boolean) => (
			<ReducedMotionContext value={createFixedStore(reduced)}>
				<Reader />
			</ReducedMotionContext>
		)

		const { rerender } = render(tree(false))

		rerender(tree(true))

		expect(readers.at(-1)).not.toBe(readers[0])

		expect(readers.at(-1)?.()).toBe(true)
	})
})
