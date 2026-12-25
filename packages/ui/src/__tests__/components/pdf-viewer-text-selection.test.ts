import { describe, expect, it, onTestFinished } from 'vitest'
import { markSelecting } from '../../components/pdf-viewer/pdf-viewer-text-selection'
import { attach, fireEvent } from '../helpers'

/**
 * When a page has the mark of a selection. jsdom lays nothing out, so
 * `browser/pdf-viewer-text-layer.test.tsx` checks what a drag selects.
 */

/** The press of the main button. jsdom gives a pointer event no `isPrimary`. */
const PRIMARY = { isPrimary: true, button: 0 }

/** Marks a page of three runs, and gives the page, two of its runs, and a selection between them. */
function setup() {
	const page = document.createElement('div')

	for (const text of ['one', 'two', 'three']) {
		page.append(Object.assign(document.createElement('span'), { textContent: text }))
	}

	attach(page)

	const stop = markSelecting(page)

	onTestFinished(() => {
		stop()

		document.getSelection()?.removeAllRanges()
	})

	const [one, two] = page.children as unknown as [Element, Element]

	/** Selects from the start of the first run to a character of the second run, or nothing. */
	function select(end: number | null) {
		const from = one.firstChild as Node

		document
			.getSelection()
			?.setBaseAndExtent(from, 0, end === null ? from : (two.firstChild as Node), end ?? 0)

		fireEvent(document, new Event('selectionchange'))
	}

	return { page, one, two, select, stop, marked: () => page.hasAttribute('data-selecting') }
}

describe('markSelecting', () => {
	it.each(['pointerUp', 'pointerCancel'] as const)(
		'marks the page from a press on a run to %s',
		(end) => {
			const { one, two, select, marked } = setup()

			fireEvent.pointerDown(one, { ...PRIMARY, pointerType: 'mouse' })

			expect(marked()).toBe(true)

			select(2)

			fireEvent[end](two, { pointerType: 'mouse' })

			expect(marked()).toBe(false)

			// A selection that the keyboard extends is not a drag.
			select(3)

			expect(marked()).toBe(false)
		},
	)

	it('marks the page when a drag from beside it reaches its text', () => {
		const { select, marked } = setup()

		fireEvent.pointerDown(document.body, { ...PRIMARY, pointerType: 'mouse' })

		expect(marked()).toBe(false)

		select(2)

		expect(marked()).toBe(true)
	})

	it.each([
		{ press: 'a right press', init: { button: 2 } },
		{ press: 'a Ctrl press', init: { button: 0, ctrlKey: true } },
	])('does not mark the page after $press, whose release a context menu can take', ({ init }) => {
		const { one, select, marked } = setup()

		fireEvent.pointerDown(one, { ...PRIMARY, ...init })

		select(3)

		expect(marked()).toBe(false)
	})

	it('keeps the mark while a finger can drag the handles, which sends no pointer event', () => {
		const { one, select, marked } = setup()

		fireEvent.pointerDown(one, { ...PRIMARY, pointerType: 'touch' })

		select(2)

		fireEvent.pointerCancel(one, { pointerType: 'touch' })

		expect(marked()).toBe(true)

		select(null)

		expect(marked()).toBe(false)
	})

	it('does not mark the page for a selection of text outside it', () => {
		const { select, marked } = setup()

		const beside = attach(Object.assign(document.createElement('p'), { textContent: 'beside' }))

		fireEvent.pointerDown(beside, { ...PRIMARY, pointerType: 'touch' })

		document.getSelection()?.selectAllChildren(beside)

		fireEvent(document, new Event('selectionchange'))

		expect(marked()).toBe(false)

		select(2)

		expect(marked()).toBe(true)
	})

	it('leaves no mark when it stops', () => {
		const { one, select, stop, marked } = setup()

		fireEvent.pointerDown(one, PRIMARY)

		stop()

		expect(marked()).toBe(false)

		select(3)

		expect(marked()).toBe(false)
	})
})
