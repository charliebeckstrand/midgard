import { expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { Field, Message } from '../../../components/fieldset'
import { Input } from '../../../components/input'
import { Form } from '../../../modules/form'
import { renderUI, screen } from '../../helpers'

// A tap sends its blur after its `pointerup`, between its `mousedown` and its
// `mouseup`. The message of the blur moves the button, and the tap must still
// give its click. The mouse half is in `browser/floating-ui/blur-press.test.tsx`.
it('gives the click of a tap below a field that the tap marks invalid', async () => {
	const onClick = vi.fn()

	renderUI(
		<Form<{ f: string }>
			validateOn="touched"
			defaultValues={{ f: '' }}
			validate={{ f: () => 'Enter a value.' }}
		>
			<Field>
				<Input name="f" aria-label="Field" />
				<Message name="f" />
			</Field>
			<button type="button" data-slot="next" onClick={onClick}>
				Next
			</button>
		</Form>,
	)

	const button = screen.getByRole('button', { name: 'Next' })

	const { top } = button.getBoundingClientRect()

	screen.getByLabelText('Field').focus()

	await commands.tapPointer('[data-slot="next"]')

	await expect.poll(() => button.getBoundingClientRect().top).toBeGreaterThan(top)

	expect(onClick).toHaveBeenCalledOnce()
})
