import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DateInput } from '../../components/date-input'
import { Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Form } from '../../modules/form'
import { act, allBySlot, fireEvent, getSlot, renderUI, screen } from '../helpers'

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

	const required = { f: (value: unknown) => (value ? undefined : 'Pick a day.') }

	const unread = 'Enter a valid date (MM/DD/YYYY).'

	it.each([
		['a rule and a message of the DateInput', required, undefined, ['Pick a day.'], unread],
		['a rule and no message of the DateInput', required, false, ['Pick a day.'], 'Pick a day.'],
		['no rule and no message of the DateInput', undefined, false, [], unread],
	])(
		'changes no issue of the form until the end of the press, with %s',
		async (_, validate, invalidMessage, before, after) => {
			const onSubmit = vi.fn()

			const { container } = renderUI(
				<Form<{ f?: Date }>
					validateOn="touched"
					defaultValues={{ f: undefined }}
					validate={validate}
					onSubmit={onSubmit}
				>
					<DateInput name="f" invalidMessage={invalidMessage} />
					<Message name="f" />
				</Form>,
			)

			const input = screen.getByRole('textbox')

			const messages = () => allBySlot(container, 'message').map((message) => message.textContent)

			fireEvent.blur(input)

			fireEvent.change(input, { target: { value: '05/0' } })

			fireEvent.pointerDown(document.body)

			fireEvent.blur(input)

			expect(messages()).toEqual(before)

			fireEvent.mouseUp(document.body)

			expect(messages()).toEqual([after])

			await act(async () => {
				fireEvent.submit(getSlot(container, 'form'))
			})

			expect(onSubmit).not.toHaveBeenCalled()
		},
	)

	it('leaves no mark on a form that resets during the press', () => {
		const { container } = renderUI(
			<Form<{ f: string }>
				validateOn="touched"
				defaultValues={{ f: '' }}
				validate={{ f: () => 'Enter a value.' }}
			>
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
