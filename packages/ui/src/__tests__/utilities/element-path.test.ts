import { describe, expect, it } from 'vitest'
import { elementAtPath, elementPath } from '../../utilities/element-path'

function tree() {
	const top = document.createElement('div')

	top.innerHTML = '<p>a</p>text<section><span></span>text<b></b></section>'

	return top
}

describe('elementPath', () => {
	it('counts elements only, not text nodes, at each level', () => {
		const top = tree()

		const bold = top.querySelector('b') as Element

		expect(elementPath(top, bold)).toEqual([1, 1])

		expect(elementAtPath(top, [1, 1])).toBe(bold)
	})

	it('gives an empty path when top does not hold the element', () => {
		const top = tree()

		const other = tree()

		expect(elementPath(top, other.querySelector('b') as Element)).toEqual([])
	})
})

describe('elementAtPath', () => {
	it('gives null when no element is at the path', () => {
		const top = tree()

		expect(elementAtPath(top, [1, 5])).toBeNull()

		expect(elementAtPath(top, [0, 0, 0])).toBeNull()
	})
})
