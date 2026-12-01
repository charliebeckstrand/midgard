import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Wysiwyg, WysiwygToolbar } from '../../modules/wysiwyg'
import { renderUI, screen, waitFor } from '../helpers'
import { editable } from './helpers/wysiwyg'

/**
 * A heading level of the toolbar is a toggle, as Bold is. A press gives the
 * block the level, and a press on the level that is on makes text again. Each
 * press keeps the focus in the field, so the virtual keyboard stays open.
 *
 * Rides the real browser because jsdom does not move the focus on a press as
 * a browser does. It also runs in WebKit, the engine of iOS Safari.
 */
describe('Wysiwyg heading levels (real browser)', () => {
	it.for([320, 800])('toggles a level and keeps the focus in the field at %i px', async (width) => {
		renderUI(
			<div style={{ width }}>
				<Wysiwyg aria-label="Notes" defaultValue="Title">
					<WysiwygToolbar />
				</Wysiwyg>
			</div>,
		)

		const field = await editable()

		const h1 = screen.getByRole('button', { name: 'Heading 1' })

		await userEvent.click(h1)

		await waitFor(() => expect(field.querySelector('h1')).toHaveTextContent('Title'))

		expect(h1).toBePressed()

		expect(field).toHaveFocus()

		await userEvent.click(h1)

		await waitFor(() => expect(field.querySelector('p')).toHaveTextContent('Title'))

		expect(h1).toBeUnpressed()

		expect(field).toHaveFocus()
	})
})
