import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Wysiwyg, WysiwygToolbar } from '../../modules/wysiwyg'
import { getSlot, present, renderUI, screen, waitFor } from '../helpers'
import { editable } from './helpers/wysiwyg'

/** Presses the space between the toolbar and the text, near its start. */
async function pressGap(container: HTMLElement) {
	await userEvent.click(getSlot(container, 'wysiwyg'), { position: { x: 12, y: 1 } })
}

/**
 * In a framed Wysiwyg, a press in the space between the toolbar and the text
 * puts the caret in the field, as a press on the text does. The space is a
 * margin of the field, so the host gets the press and not the field.
 *
 * Rides the real browser because jsdom lays nothing out and has no selection.
 */
describe('Wysiwyg toolbar gap press (real browser)', () => {
	it('loads the editor and moves the focus to the field before the first load', async () => {
		const { container } = renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="First">
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		await pressGap(container)

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveClass('ProseMirror'))

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus())
	})

	it('puts the caret in the first row of text', async () => {
		const { container } = renderUI(
			<Wysiwyg aria-label="Notes" defaultValue={'First\n\nSecond'}>
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		await editable()

		await userEvent.keyboard('{Control>}{End}{/Control}')

		await pressGap(container)

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus())

		const first = present(screen.getByRole('textbox').querySelector('p'), 'the first paragraph')

		expect(first.contains(getSelection()?.anchorNode ?? null)).toBe(true)
	})

	it.for([false, true])(
		'keeps the focus in the field on a press between the buttons of the toolbar (separated: %s)',
		async (separated) => {
			const onBlur = vi.fn()

			const { container } = renderUI(
				<Wysiwyg aria-label="Notes" defaultValue="First" separated={separated} onBlur={onBlur}>
					<WysiwygToolbar actions={['bold', 'quote']} />
				</Wysiwyg>,
			)

			const field = await editable()

			await userEvent.click(screen.getByRole('separator'))

			expect(field).toHaveFocus()

			// The inline padding of the row, before the toolbar.
			await userEvent.click(getSlot(container, 'wysiwyg-toolbar'), { position: { x: 1, y: 8 } })

			expect(field).toHaveFocus()

			expect(onBlur).not.toHaveBeenCalled()
		},
	)

	it('keeps the focus on a press in a custom row, and gives it to a text control there', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="First">
				<div>
					<button type="button">Insert</button>
					<span>Words</span>
					<input aria-label="Find" />
				</div>
			</Wysiwyg>,
		)

		const field = await editable('Notes')

		await userEvent.click(screen.getByRole('button', { name: 'Insert' }))

		await userEvent.click(screen.getByText('Words'))

		expect(field).toHaveFocus()

		await userEvent.click(screen.getByRole('textbox', { name: 'Find' }))

		expect(screen.getByRole('textbox', { name: 'Find' })).toHaveFocus()
	})

	it('does not move the focus while the field is disabled', async () => {
		const { container } = renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="First" disabled>
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		await pressGap(container)

		expect(screen.getByRole('textbox')).not.toHaveFocus()
	})
})
