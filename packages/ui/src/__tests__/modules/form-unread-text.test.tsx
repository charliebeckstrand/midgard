import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CreditCardInputExpiry } from '../../components/credit-card-input'
import { DateInput } from '../../components/date-input'
import { DatePicker } from '../../components/date-picker'
import { Field, Label, Message } from '../../components/fieldset'
import { Form, FormErrorSummary, FormReset, useFormStatus } from '../../modules/form'
import { act, fireEvent, getAllSlots, getSlot, renderUI, screen } from '../helpers'

// A control that cannot read its text gives its field no value. The form
// refuses the submit, so the text is not dropped.

async function submit(container: HTMLElement) {
	await act(async () => {
		fireEvent.submit(getSlot(container, 'form'))
	})
}

/** Types `text` in the only text field, and leaves the field. */
function enter(text: string) {
	const input = screen.getByRole<HTMLInputElement>('textbox')

	fireEvent.change(input, { target: { value: text } })

	fireEvent.blur(input)

	return input
}

const day = new Date(2026, 4, 1)

const messages = (container: HTMLElement) =>
	getAllSlots(container, 'message').map((message) => message.textContent)

describe('Form with text that a control cannot read', () => {
	it.each<[string, ReactNode, unknown, string]>([
		['DateInput', <DateInput key="f" name="f" />, day, '05/01/20'],
		['DatePicker', <DatePicker key="f" name="f" input />, day, '05/01/20'],
		['CreditCardInputExpiry', <CreditCardInputExpiry key="f" name="f" />, '', '01/20'],
	])('refuses the submit and focuses %s', async (_, control, initial, text) => {
		const onSubmit = vi.fn()

		const onInvalidSubmit = vi.fn()

		const { container } = renderUI(
			<Form<{ f: unknown }>
				defaultValues={{ f: initial }}
				onSubmit={onSubmit}
				onInvalidSubmit={onInvalidSubmit}
			>
				{control}
			</Form>,
		)

		const input = enter(text)

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onInvalidSubmit).toHaveBeenCalledWith({ f: messages(container) }, null)

		expect(input).toHaveFocus()

		expect(input).toHaveValue(text)
	})

	it('submits after the reader completes the text', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form<{ f?: Date }> defaultValues={{ f: day }} onSubmit={onSubmit}>
				<DateInput name="f" />
			</Form>,
		)

		enter('05/01/20')

		enter('05/02/2026')

		await submit(container)

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ f: new Date(2026, 4, 2) })
	})

	it('shows one message, not the issue of the rule for an empty value', async () => {
		const { container } = renderUI(
			<Form<{ f?: Date }>
				defaultValues={{ f: undefined }}
				validate={{ f: (value) => (value ? undefined : 'Enter a date.') }}
			>
				<Field>
					<Label>Date</Label>
					<DateInput name="f" invalidMessage="Not a date." />
					<Message name="f" />
				</Field>
			</Form>,
		)

		enter('02/30/2026')

		await submit(container)

		expect(messages(container)).toEqual(['Not a date.'])

		enter('')

		expect(messages(container)).toEqual(['Enter a date.'])
	})

	it('shows the issue in the bound Message when the control shows none', () => {
		const { container } = renderUI(
			<Form<{ f?: Date }> defaultValues={{ f: undefined }}>
				<DateInput name="f" invalidMessage={false} />
				<Message name="f" />
			</Form>,
		)

		enter('02/30/2026')

		expect(messages(container)).toHaveLength(1)
	})

	it('gives the summary a row, and marks the form not valid', async () => {
		function Status() {
			return <output>{String(useFormStatus()?.valid)}</output>
		}

		const { container } = renderUI(
			<Form<{ f?: Date }> defaultValues={{ f: undefined }}>
				<FormErrorSummary />
				<DateInput name="f" invalidMessage="Not a date." />
				<Status />
			</Form>,
		)

		enter('02/30/2026')

		expect(screen.getByRole('status')).toHaveTextContent('false')

		await submit(container)

		expect(screen.getByRole('link', { name: 'Not a date.' })).toBeInTheDocument()
	})

	it('drops the refusal with the text at a reset', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form<{ f?: Date }> defaultValues={{ f: day }} onSubmit={onSubmit}>
				<DateInput name="f" />
				<FormReset>Reset</FormReset>
			</Form>,
		)

		enter('05/01/20')

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		await submit(container)

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ f: day })
	})

	it('drops the refusal when the control unmounts', async () => {
		const onSubmit = vi.fn()

		const form = (shown: boolean) => (
			<Form<{ f?: Date }> defaultValues={{ f: undefined }} onSubmit={onSubmit}>
				{shown && <DateInput name="f" />}
			</Form>
		)

		const { container, rerender } = renderUI(form(true))

		enter('02/30/2026')

		rerender(form(false))

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()
	})
})
