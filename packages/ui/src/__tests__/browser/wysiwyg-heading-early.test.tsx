import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Wysiwyg, WysiwygToolbar } from '../../modules/wysiwyg'
import { present, renderUI, screen, waitFor } from '../helpers'
import { holdEditorLoad, load } from './helpers/wysiwyg-early-input'

/**
 * The heading level before the editor loads. The markup gives the level, so
 * the heading button of the level of the block of the caret is pressed from
 * the first paint, or of the first block when the caret is not in the field,
 * as the editor does when it comes. A press before the load starts the load,
 * and the toggle runs when the editor comes.
 *
 * Rides the real browser because the static field of jsdom has no selection
 * as a browser gives it.
 */
describe('Wysiwyg heading level before the load (real browser)', () => {
	holdEditorLoad()

	function renderField(defaultValue: string) {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue={defaultValue}>
				<WysiwygToolbar />
			</Wysiwyg>,
		)
	}

	/** The heading level that the toolbar shows as pressed. */
	function pressedLevel(): string | null {
		const pressed = ['Heading 1', 'Heading 2', 'Heading 3'].filter(
			(name) => screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true',
		)

		return pressed.join() || null
	}

	it('shows the level of the first block when the caret is not in the field', async () => {
		renderField('# Title\n\nBody')

		expect(screen.getByRole('textbox')).not.toHaveClass('ProseMirror')

		expect(pressedLevel()).toBe('Heading 1')
	})

	it('shows the level of the block of the caret, and follows a move of the caret', async () => {
		renderField('Title\n\n## Sub')

		const field = screen.getByRole('textbox')

		field.focus()

		const h2 = present(field.querySelector('h2'), 'the heading')

		window.getSelection()?.collapse(h2.firstChild ?? h2, 1)

		await waitFor(() => expect(pressedLevel()).toBe('Heading 2'))

		const p = present(field.querySelector('p'), 'the paragraph')

		window.getSelection()?.collapse(p.firstChild ?? p, 1)

		await waitFor(() => expect(pressedLevel()).toBeNull())

		expect(field).not.toHaveClass('ProseMirror')
	})

	it('shows no level for a heading below level 3', () => {
		renderField('#### Deep\n\nBody')

		expect(pressedLevel()).toBeNull()
	})

	it('shows no level for a selection of blocks with different levels', async () => {
		renderField('# Title\n\n## Sub')

		const field = screen.getByRole('textbox')

		field.focus()

		const h1 = present(field.querySelector('h1'), 'the first heading')

		const h2 = present(field.querySelector('h2'), 'the second heading')

		window.getSelection()?.setBaseAndExtent(h1.firstChild ?? h1, 0, h2.firstChild ?? h2, 1)

		await waitFor(() => expect(pressedLevel()).toBeNull())
	})

	it('starts the load on a press, and toggles the level off when the editor comes', async () => {
		renderField('# Title\n\nBody')

		await userEvent.click(screen.getByRole('button', { name: 'Heading 1' }))

		expect(screen.getByRole('textbox')).not.toHaveClass('ProseMirror')

		// The editor replaces the markup, so the field is the element that it gives.
		const field = await load()

		await waitFor(() => expect(field.querySelector('h1')).toBeNull())

		expect(field.querySelector('p')).toHaveTextContent('Title')

		expect(pressedLevel()).toBeNull()
	})
})
