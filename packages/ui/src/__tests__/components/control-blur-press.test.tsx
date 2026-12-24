import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { DateInput } from '../../components/date-input'
import { Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Form } from '../../modules/form'
import { allBySlot, fireEvent, getSlot, renderUI, screen } from '../helpers'

// jsdom has no layout, so these cases read the order of the changes. The
// browser half is in `browser/floating-ui/blur-press.test.tsx`.

describe('a blur while a press is down', () => {
	it('marks a DateInput at once, and shows its message at the end of the press', () => {
		const { container } = renderUI(<DateInput />)

		const input = screen.getByRole('textbox')

		fireEvent.change(input, { target: { value: '05/0' } })

		fireEvent.pointerDown(document.body)

		fireEvent.blur(input)

		expect(input).toBeInvalid()

		expect(allBySlot(container, 'message')).toHaveLength(0)

		fireEvent.mouseUp(document.body)

		expect(allBySlot(container, 'message')).toHaveLength(1)
	})

	it('leaves no mark on a form that resets during the press', () => {
		const { container } = renderUI(
			<Form<{ f: string }> defaultValues={{ f: '' }} validate={{ f: () => 'Enter a value.' }}>
				<Input name="f" />
				<Message name="f" />
			</Form>,
		)

		fireEvent.pointerDown(document.body)

		fireEvent.blur(screen.getByRole('textbox'))

		fireEvent.reset(getSlot(container, 'form'))

		fireEvent.mouseUp(document.body)

		expect(allBySlot(container, 'message')).toHaveLength(0)

		fireEvent.blur(screen.getByRole('textbox'))

		expect(allBySlot(container, 'message')).toHaveLength(1)
	})

	it('shows no message when a value from outside replaces the text during the press', () => {
		function Controlled() {
			const [value, setValue] = useState<Date | undefined>(undefined)

			return <DateInput value={value} onBlur={() => setValue(new Date(2026, 4, 1))} />
		}

		const { container } = renderUI(<Controlled />)

		const input = screen.getByRole('textbox')

		fireEvent.change(input, { target: { value: '05/0' } })

		fireEvent.pointerDown(document.body)

		fireEvent.blur(input)

		fireEvent.mouseUp(document.body)

		expect(input).toHaveValue('05/01/2026')

		expect(input).toBeValid()

		expect(allBySlot(container, 'message')).toHaveLength(0)
	})
})
