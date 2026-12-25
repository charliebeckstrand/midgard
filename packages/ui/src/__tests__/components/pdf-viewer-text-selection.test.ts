import { describe, expect, it, onTestFinished } from 'vitest'
import { steadySelection } from '../../components/pdf-viewer/pdf-viewer-text-selection'
import { attach, fireEvent } from '../helpers'

/**
 * The place of the backstop among the runs of a page. jsdom lays nothing out, so
 * `browser/pdf-viewer-text-layer.test.tsx` checks what a drag selects.
 */

/** The press of the main button. jsdom gives a pointer event no `isPrimary`. */
const PRIMARY = { isPrimary: true, button: 0 }

/** Holds a page of three runs, and gives the runs and the order of the children. */
function setup() {
	const page = document.createElement('div')

	for (const text of ['one', 'two', 'three']) {
		page.append(Object.assign(document.createElement('span'), { textContent: text }))
	}

	attach(page)

	const stop = steadySelection(page)

	onTestFinished(() => {
		stop()

		document.getSelection()?.removeAllRanges()
	})

	const [one, two, three] = page.children as unknown as [Element, Element, Element]

	/** The text of each run in order, with `|` for the backstop. */
	const order = () => [...page.children].map((child) => child.textContent || '|').join(' ')

	/** Selects from one character of a run to a character of a run, as a drag does. */
	function select(from: Element, fromOffset: number, to: Element, toOffset: number) {
		document
			.getSelection()
			?.setBaseAndExtent(from.firstChild as Node, fromOffset, to.firstChild as Node, toOffset)

		fireEvent(document, new Event('selectionchange'))
	}

	return { page, one, two, three, order, select, stop }
}

describe('steadySelection', () => {
	it('puts the backstop after the run where a forward drag ends', () => {
		const { one, two, order, select } = setup()

		fireEvent.pointerDown(one, PRIMARY)

		select(one, 1, two, 2)

		expect(order()).toBe('one two | three')
	})

	it('puts the backstop before the run where a backward drag ends', () => {
		const { two, three, order, select } = setup()

		fireEvent.pointerDown(three, PRIMARY)

		select(three, 2, two, 1)

		expect(order()).toBe('one | two three')

		select(three, 2, three, 1)

		expect(order()).toBe('one two | three')
	})

	it('puts the backstop before a run that a forward drag has only reached', () => {
		const { one, three, order, select } = setup()

		fireEvent.pointerDown(one, PRIMARY)

		select(one, 1, three, 0)

		expect(order()).toBe('one two | three')
	})

	it('has the backstop there from a press on a run, but not from a press between runs', () => {
		const { page, one, order, select } = setup()

		fireEvent.pointerDown(one, PRIMARY)

		select(one, 1, one, 1)

		expect(order()).toBe('one | two three')

		fireEvent.pointerUp(one)

		fireEvent.pointerDown(page, PRIMARY)

		select(one, 1, one, 1)

		expect(order()).toBe('one two three')
	})

	it.each(['pointerUp', 'pointerCancel'] as const)('removes the backstop on %s', (end) => {
		const { one, two, order, select } = setup()

		fireEvent.pointerDown(one, { ...PRIMARY, pointerType: 'mouse' })

		select(one, 1, two, 2)

		fireEvent[end](two, { pointerType: 'mouse' })

		expect(order()).toBe('one two three')

		// A selection that the keyboard extends is not a drag.
		select(one, 1, two, 3)

		expect(order()).toBe('one two three')
	})

	it.each([
		{ press: 'a right press', init: { button: 2 } },
		{ press: 'a Ctrl press', init: { button: 0, ctrlKey: true } },
	])('has no backstop after $press, whose release a context menu can take', ({ init }) => {
		const { one, two, order, select } = setup()

		fireEvent.pointerDown(one, { ...PRIMARY, ...init })

		select(one, 1, one, 1)

		expect(order()).toBe('one two three')

		select(one, 0, two, 3)

		expect(order()).toBe('one two three')
	})

	it('has the backstop while a finger drags a handle, which sends no pointer event', () => {
		const { one, two, order, select } = setup()

		fireEvent.pointerDown(one, { ...PRIMARY, pointerType: 'touch' })

		fireEvent.pointerCancel(one, { pointerType: 'touch' })

		select(one, 0, two, 3)

		expect(order()).toBe('one two | three')
	})

	it('leaves no backstop when it stops', () => {
		const { one, two, order, select, stop } = setup()

		fireEvent.pointerDown(one, PRIMARY)

		select(one, 1, two, 2)

		stop()

		expect(order()).toBe('one two three')

		select(one, 1, two, 3)

		expect(order()).toBe('one two three')
	})
})
