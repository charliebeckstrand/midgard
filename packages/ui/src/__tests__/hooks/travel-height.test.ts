import { animateValue } from 'motion'
import { describe, expect, it, vi } from 'vitest'
import { travelHeight } from '../../hooks/travel-height'

/** Makes the `animateValue` spy run nothing, and gives the options of its call. */
function capture() {
	vi.mocked(animateValue).mockReturnValueOnce({ speed: 1, stop: vi.fn() } as never)

	return () => {
		const options = vi.mocked(animateValue).mock.calls.at(-1)?.[0]

		if (!options) throw new Error('animateValue was not called')

		return options
	}
}

describe('travelHeight', () => {
	it('pins the element at the origin, and travels from the origin to the target', () => {
		const options = capture()

		const element = document.createElement('div')

		travelHeight(element, 100, 300, { duration: 0.2 })

		expect(element.style.height).toBe('100px')

		expect(options().keyframes).toEqual([100, 300])
	})

	it('writes the height of each frame', () => {
		const options = capture()

		const element = document.createElement('div')

		travelHeight(element, 100, 300, { duration: 0.2 })

		options().onUpdate?.(200)

		expect(element.style.height).toBe('200px')
	})

	it('hands the height back to layout on arrival, and then calls onSettle', () => {
		const options = capture()

		const element = document.createElement('div')

		const onSettle = vi.fn(() => {
			expect(element.style.height).toBe('')
		})

		travelHeight(element, 100, 300, { duration: 0.2 }, onSettle)

		options().onComplete?.()

		expect(element.style.height).toBe('')

		expect(onSettle).toHaveBeenCalledOnce()
	})
})
