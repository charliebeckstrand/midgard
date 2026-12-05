import { describe, expect, it } from 'vitest'
import { ROVING_ROOT, rovesBetween, rovingRootProps } from '../../hooks/a11y/roving-root'

/**
 * Builds `html` in a tree out of the document, and gives the function that
 * finds an element in it by its `id`. The page stays as it was.
 */
function makeTree(html: string): (id: string) => HTMLElement {
	const root = document.createElement('div')

	root.innerHTML = html

	return (id) => {
		const el = root.querySelector<HTMLElement>(`#${id}`)

		if (el === null) throw new Error(`no element #${id}`)

		return el
	}
}

describe('rovingRootProps', () => {
	it('marks a container that roves, and no container that does not', () => {
		expect(rovingRootProps()).toEqual({ [ROVING_ROOT]: '' })

		expect(rovingRootProps(false)).toEqual({ [ROVING_ROOT]: undefined })
	})
})

describe('rovesBetween', () => {
	it('holds for two items of one roving container', () => {
		const el = makeTree(
			`<div ${ROVING_ROOT}><button id="a"></button><button id="b"></button></div>`,
		)

		expect(rovesBetween(el('a'), el('b'))).toBe(true)
	})

	it('does not hold for a move into a roving container, or between two controls of the page', () => {
		const el = makeTree(
			`<button id="page"></button><button id="other"></button><div ${ROVING_ROOT}><button id="item"></button></div>`,
		)

		expect(rovesBetween(el('page'), el('item'))).toBe(false)

		expect(rovesBetween(el('item'), el('page'))).toBe(false)

		expect(rovesBetween(el('page'), el('other'))).toBe(false)
	})

	it('does not hold for two roving containers side by side', () => {
		const el = makeTree(
			`<div ${ROVING_ROOT}><button id="a"></button></div><div ${ROVING_ROOT}><button id="b"></button></div>`,
		)

		expect(rovesBetween(el('a'), el('b'))).toBe(false)
	})

	it('holds for a move between an outer container and a container in it', () => {
		const el = makeTree(
			`<div ${ROVING_ROOT}><button id="tool"></button><div ${ROVING_ROOT}><button id="segment"></button></div></div>`,
		)

		expect(rovesBetween(el('tool'), el('segment'))).toBe(true)

		expect(rovesBetween(el('segment'), el('tool'))).toBe(true)
	})

	it('holds for two radio buttons of one native group only', () => {
		const el = makeTree(`
			<input type="radio" name="size" id="a" /><input type="radio" name="size" id="b" />
			<input type="radio" name="color" id="c" />
			<input type="radio" id="d" /><input type="radio" id="e" />
			<form><input type="radio" name="size" id="f" /></form>
		`)

		expect(rovesBetween(el('a'), el('b'))).toBe(true)

		expect(rovesBetween(el('a'), el('c'))).toBe(false)

		// A radio button with no name is a group of its own.
		expect(rovesBetween(el('d'), el('e'))).toBe(false)

		// A form holds a group of its own.
		expect(rovesBetween(el('a'), el('f'))).toBe(false)
	})
})
