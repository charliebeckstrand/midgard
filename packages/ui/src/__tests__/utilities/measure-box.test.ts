import { afterEach, describe, expect, it, vi } from 'vitest'
import { maxHeightIn, measureBox } from '../../utilities/measure-box'

function capped(maxHeight: string) {
	const element = document.createElement('div')

	element.style.maxHeight = maxHeight

	document.body.append(element)

	return element
}

afterEach(() => {
	document.body.replaceChildren()
})

describe('measureBox', () => {
	it('reads the border box of an observer entry', () => {
		expect(measureBox(capped('none'), { inlineSize: 120, blockSize: 40 })).toEqual({
			inline: 120,
			block: 40,
		})
	})

	it('reads the box of the element where no entry is given', () => {
		const element = capped('none')

		vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 120, 40))

		expect(measureBox(element)).toEqual({ inline: 120, block: 40 })
	})
})

describe('maxHeightIn', () => {
	it('reads a px cap', () => {
		expect(maxHeightIn(capped('300px'), 800)).toBe(300)
	})

	it('reads a % cap as a share of the room', () => {
		expect(maxHeightIn(capped('85%'), 800)).toBe(680)
	})

	it('gives the room when the cap is taller than the room', () => {
		expect(maxHeightIn(capped('1200px'), 800)).toBe(800)
	})

	it('gives the room when there is no cap', () => {
		expect(maxHeightIn(capped('none'), 800)).toBe(800)
	})
})
