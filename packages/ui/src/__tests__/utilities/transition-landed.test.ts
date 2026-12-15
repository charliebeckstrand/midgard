import { describe, expect, it, vi } from 'vitest'
import { whenLanded } from '../../utilities/transition-landed'
import { deferred } from '../helpers/deferred'
import { tick } from '../helpers/frames'

/** A layer whose subtree runs the given animations. */
function layerWith(animations: object[]): Element {
	const layer = document.createElement('div')

	Object.defineProperty(layer, 'getAnimations', {
		value: (options?: GetAnimationsOptions) => {
			expect(options).toEqual({ subtree: true })

			return animations
		},
	})

	return layer
}

/** A CSS transition of `property`, which lands when the case settles it. */
function transition(property: string) {
	const finished = deferred<Animation>()

	return { animation: { transitionProperty: property, finished: finished.promise }, finished }
}

describe('whenLanded', () => {
	it('calls at once when no layer is mounted', () => {
		const land = vi.fn()

		whenLanded(null, 'fill', land)

		expect(land).toHaveBeenCalledOnce()
	})

	it('calls at once where the browser has no getAnimations, as in jsdom', () => {
		const land = vi.fn()

		whenLanded(document.createElement('div'), 'fill', land)

		expect(land).toHaveBeenCalledOnce()
	})

	it('waits for each transition of the property, and for no other animation', async () => {
		const first = transition('fill')

		const second = transition('fill')

		const opacity = transition('opacity')

		const land = vi.fn()

		whenLanded(layerWith([first.animation, opacity.animation, second.animation]), 'fill', land)

		first.finished.resolve(first.animation as unknown as Animation)

		// The promises that one landed transition starts settle before this read.
		await tick()

		expect(land).not.toHaveBeenCalled()

		// A cancel rejects `finished`, and lands the transition too.
		second.finished.reject(new DOMException('cancel', 'AbortError'))

		await vi.waitFor(() => expect(land).toHaveBeenCalledOnce())
	})

	it('calls at once when only other properties run', () => {
		const land = vi.fn()

		whenLanded(layerWith([transition('opacity').animation]), 'fill', land)

		expect(land).toHaveBeenCalledOnce()
	})

	it('waits on each property of a list', async () => {
		const left = transition('margin-left')

		const right = transition('margin-right')

		const land = vi.fn()

		whenLanded(
			layerWith([left.animation, transition('opacity').animation, right.animation]),
			['margin-left', 'margin-right'],
			land,
		)

		left.finished.resolve(left.animation as unknown as Animation)

		// The promises that one landed transition starts settle before this read.
		await tick()

		expect(land).not.toHaveBeenCalled()

		right.finished.resolve(right.animation as unknown as Animation)

		await vi.waitFor(() => expect(land).toHaveBeenCalledOnce())
	})

	it('does not call after the cancel', async () => {
		const fill = transition('fill')

		const land = vi.fn()

		const cancel = whenLanded(layerWith([fill.animation]), 'fill', land)

		cancel()

		fill.finished.resolve(fill.animation as unknown as Animation)

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(land).not.toHaveBeenCalled()
	})
})
