import { describe, expect, it } from 'vitest'
import { Textarea } from '../../../components/textarea'
import { readCaretLine } from '../../../utilities/caret-line'
import { renderUI, screen } from '../../helpers'

/**
 * `readCaretLine` measures a copy of a text area. The browser gives the character at a
 * point of the real field, so each case compares the result with that.
 */

/** Words of different lengths, with a word longer than a line, an empty line, and a line of its own. */
const TEXT = [
	'The noodles were extraordinarily good, and the neighborhood was wonderfully quiet at night.',
	'',
	`Look at https://example.com/${'a'.repeat(90)} for the menu.`,
	'Short.',
	'We went back the next morning because everybody recommended the unbelievable breakfast.',
].join('\n')

function renderNote(props: { style?: React.CSSProperties } = {}) {
	renderUI(
		<form data-testid="form" style={{ width: 220 }}>
			<Textarea aria-label="Note" name="note" resize="auto" defaultValue={TEXT} {...props} />
		</form>,
	)

	return screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note' })
}

/** The offset of the character at `x` in each line that `field` shows, with the middle of the line. */
function readLines(field: HTMLTextAreaElement, x: number) {
	const style = getComputedStyle(field)

	const height = Number.parseFloat(style.lineHeight)

	const box = field.getBoundingClientRect()

	const start = box.top + field.clientTop + Number.parseFloat(style.paddingTop) - field.scrollTop

	const count = Math.round((field.scrollHeight - Number.parseFloat(style.paddingTop) * 2) / height)

	return Array.from({ length: count }, (_, index) => {
		const middle = start + (index + 0.5) * height

		const offset = document.caretPositionFromPoint(box.left + x, middle)?.offset ?? 0

		return { middle, offset, height }
	}).filter(({ middle }) => middle > box.top && middle < box.bottom)
}

describe('readCaretLine', () => {
	it.each([20, 60, 120])('covers the line of a caret %i px into each wrapped line', (x) => {
		const field = renderNote()

		const lines = readLines(field, x)

		expect(lines.length).toBeGreaterThan(10)

		for (const { middle, offset, height } of lines) {
			field.setSelectionRange(offset, offset)

			const line = readCaretLine(field)

			expect(line?.top).toBeLessThan(middle)

			expect(line?.bottom).toBeGreaterThan(middle)

			// The line of the caret, and at most the line after it.
			expect((line?.bottom ?? 0) - (line?.top ?? 0)).toBeLessThanOrEqual(height * 2 + 0.5)
		}
	})

	it('follows the scroll of a field with a maximum height', () => {
		const field = renderNote({ style: { maxHeight: 120 } })

		field.scrollTop = 100

		const lines = readLines(field, 20)

		expect(lines.length).toBeGreaterThan(1)

		for (const { middle, offset } of lines) {
			field.setSelectionRange(offset, offset)

			const line = readCaretLine(field)

			expect(line?.top).toBeLessThan(middle)

			expect(line?.bottom).toBeGreaterThan(middle)
		}
	})

	it('reads the end of the selection that the reader moves', () => {
		const field = renderNote()

		field.setSelectionRange(0, TEXT.length, 'forward')

		const end = readCaretLine(field)

		field.setSelectionRange(0, TEXT.length, 'backward')

		const start = readCaretLine(field)

		expect(start?.bottom).toBeLessThan(end?.top ?? 0)

		// No line comes after the last one.
		expect(end?.bottom).toBeLessThanOrEqual(field.getBoundingClientRect().bottom)
	})

	it('leaves the field and its form as they were', () => {
		const field = renderNote()

		const form = screen.getByTestId<HTMLFormElement>('form')

		const { outerHTML } = form

		field.setSelectionRange(4, 9)

		readCaretLine(field)

		expect(form.outerHTML).toBe(outerHTML)

		expect([field.value, field.selectionStart, field.selectionEnd]).toEqual([TEXT, 4, 9])
	})

	it('reads an empty block of editable content', () => {
		renderUI(
			<div data-testid="note" contentEditable suppressContentEditableWarning>
				<p>First</p>
				<p data-testid="empty">
					<br />
				</p>
			</div>,
		)

		const empty = screen.getByTestId('empty')

		getSelection()?.collapse(empty, 0)

		const line = readCaretLine(screen.getByTestId('note'))

		const box = empty.getBoundingClientRect()

		expect(line?.top).toBeGreaterThanOrEqual(box.top - 0.5)

		expect(line?.bottom).toBeLessThanOrEqual(box.bottom + 0.5)
	})

	it('gives nothing for a field of one line, or for a selection in another place', () => {
		renderUI(
			<>
				<input aria-label="Name" />
				<div data-testid="note" contentEditable suppressContentEditableWarning>
					Text
				</div>
				<p data-testid="page">Page</p>
			</>,
		)

		getSelection()?.collapse(screen.getByTestId('page').firstChild, 1)

		expect(readCaretLine(screen.getByRole('textbox', { name: 'Name' }))).toBeNull()

		expect(readCaretLine(screen.getByTestId('note'))).toBeNull()
	})
})
