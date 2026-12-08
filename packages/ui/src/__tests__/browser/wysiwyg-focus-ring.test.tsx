import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { WysiwygHandle } from '../../modules/wysiwyg'
import { Wysiwyg } from '../../modules/wysiwyg'
import { renderUI, screen, waitFor } from '../helpers'

/**
 * The focus ring of a Wysiwyg that a script focuses. ProseMirror gives no focus
 * options, so the view gets the focus through `focusFromInput` first. The
 * field is editable content, so it shows the ring after a press of a pointer
 * and after a key press, as it does after a click.
 */
describe('Wysiwyg focus ring (real browser)', () => {
	async function render() {
		const ref = createRef<WysiwygHandle>()

		renderUI(
			<>
				<button type="button">Before</button>
				<Wysiwyg ref={ref} aria-label="Notes" defaultValue="day" />
			</>,
		)

		const focus = () => ref.current?.focus()

		// The first focus loads the editor. The cases below focus the editor.
		focus()

		await waitFor(() =>
			expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveClass('ProseMirror'),
		)

		const field = screen.getByRole('textbox', { name: 'Notes' })

		await waitFor(() => expect(field).toHaveFocus())

		return { field, focus }
	}

	it('gives the field the focus with a ring after a press of a pointer', async () => {
		const { field, focus } = await render()

		await userEvent.click(screen.getByRole('button', { name: 'Before' }))

		focus()

		await waitFor(() => expect(field).toHaveFocus())

		expect(field.matches(':focus-visible')).toBe(true)
	})

	it('gives the field the focus with a ring after a key press', async () => {
		const { field, focus } = await render()

		await userEvent.click(screen.getByRole('button', { name: 'Before' }))

		await userEvent.keyboard('{Shift}')

		focus()

		await waitFor(() => expect(field).toHaveFocus())

		expect(field.matches(':focus-visible')).toBe(true)
	})
})
