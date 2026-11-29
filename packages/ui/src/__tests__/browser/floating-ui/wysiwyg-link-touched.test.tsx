import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Form } from '../../../modules/form'
import { Wysiwyg, WysiwygToolbar } from '../../../modules/wysiwyg'
import { renderUI, screen, waitFor } from '../../helpers'
import { FieldProbe, getFieldProbe } from '../../helpers/field-probe'
import { editable } from '../helpers/wysiwyg'

/**
 * The touched mark of a bound Wysiwyg while its link dialog is open. The dialog
 * is a portal: it is in the field, but not in its DOM. A Tab in the dialog is a
 * focus move of the browser, not of a script, so it runs only here.
 */
describe('Wysiwyg link dialog touched (real browser)', () => {
	it('does not touch the field when Tab moves the focus in the link dialog', async () => {
		renderUI(
			<Form defaultValues={{ notes: 'Ship it' }}>
				<Wysiwyg aria-label="Notes" name="notes">
					<WysiwygToolbar actions={['link']} />
				</Wysiwyg>
				<FieldProbe name="notes" />
			</Form>,
		)

		await editable()

		await userEvent.keyboard('{Control>}k{/Control}')

		const text = await screen.findByRole('textbox', { name: 'Text' })

		await waitFor(() => expect(text).toHaveFocus())

		await userEvent.keyboard('{Tab}')

		await waitFor(() => expect(screen.getByRole('textbox', { name: 'URL' })).toHaveFocus())

		expect(getFieldProbe('notes')).toHaveAttribute('data-touched', 'false')
	})
})
