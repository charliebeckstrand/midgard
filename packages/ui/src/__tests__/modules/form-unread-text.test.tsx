import type { ReactNode } from 'react'
import { Activity } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CreditCardInputExpiry } from '../../components/credit-card-input'
import { DateInput } from '../../components/date-input'
import { DatePicker } from '../../components/date-picker'
import { Field, Label, Message } from '../../components/fieldset'
import {
	Form,
	FormErrorSummary,
	FormReset,
	schemaResolver,
	useFormActions,
	useFormStatus,
} from '../../modules/form'
import type { FormSchema } from '../../modules/form/engine/form-schema-resolver'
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

/** Writes the field from another part of the form. */
function SetDay() {
	const actions = useFormActions()

	return (
		<button type="button" onClick={() => actions?.setValue('f', day)}>
			Set
		</button>
	)
}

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

		// The end of the refusal waits for a microtask after the commit.
		await act(async () => {})

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('keeps the refusal while a tab hides the field, and drops it at a reset', async () => {
		const onSubmit = vi.fn()

		const form = (mode: 'visible' | 'hidden') => (
			<Form<{ f?: Date }> defaultValues={{ f: undefined }} onSubmit={onSubmit}>
				<Activity mode={mode}>
					<DateInput name="f" />
				</Activity>
			</Form>
		)

		const { container, rerender } = renderUI(form('visible'))

		enter('05/01/20')

		rerender(form('hidden'))

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		fireEvent.reset(getSlot(container, 'form'))

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it.each<[string, (disabled: boolean) => ReactNode, string]>([
		['DateInput', (disabled) => <DateInput name="f" disabled={disabled} />, '05/01/20'],
		[
			'CreditCardInputExpiry',
			(disabled) => <CreditCardInputExpiry name="f" disabled={disabled} />,
			'01/20',
		],
	])('lets a submit pass a disabled %s', async (_, control, text) => {
		const onSubmit = vi.fn()

		const form = (disabled: boolean) => (
			<Form<{ f?: unknown }> defaultValues={{ f: undefined }} onSubmit={onSubmit}>
				{control(disabled)}
			</Form>
		)

		const { container, rerender } = renderUI(form(false))

		enter(text)

		rerender(form(true))

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('shows the issue of the rule when the control shows none', async () => {
		const { container } = renderUI(
			<Form<{ f?: Date }>
				defaultValues={{ f: undefined }}
				validate={{ f: (value) => (value ? undefined : 'Enter a date.') }}
			>
				<DateInput name="f" invalidMessage={false} />
				<Message name="f" />
			</Form>,
		)

		enter('02/30/2026')

		await submit(container)

		expect(messages(container)).toEqual(['Enter a date.'])
	})

	it('keeps the issue of a rule that judges the text of the field', async () => {
		const onInvalidSubmit = vi.fn()

		const { container } = renderUI(
			<Form
				defaultValues={{ f: '' }}
				validate={{ f: () => 'This card has expired.' }}
				onInvalidSubmit={onInvalidSubmit}
			>
				<CreditCardInputExpiry name="f" />
				<Message name="f" />
			</Form>,
		)

		enter('01/20')

		await submit(container)

		expect(onInvalidSubmit).toHaveBeenCalledWith({ f: ['This card has expired.'] }, null)

		expect(messages(container)).toContain('This card has expired.')
	})

	it('gives no issue of the whole form for a value that the reader did not enter', async () => {
		const onInvalidSubmit = vi.fn()

		const defaults: { f: Date | undefined } = { f: undefined }

		// The issue has no path, so it is about the whole form.
		const schema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: () => ({ issues: [{ message: 'Enter a start or an end date.' }] }),
			},
		} satisfies FormSchema

		const { container } = renderUI(
			<Form
				defaultValues={defaults}
				validate={schemaResolver(schema, defaults)}
				onInvalidSubmit={onInvalidSubmit}
			>
				<DateInput name="f" invalidMessage="Not a date." />
			</Form>,
		)

		enter('02/30/2026')

		await submit(container)

		expect(onInvalidSubmit).toHaveBeenCalledWith({ f: ['Not a date.'] }, null)
	})

	it.each<[string, (disabled: boolean) => ReactNode, () => void]>([
		['gets a value', () => <DateInput name="f" />, () => fireEvent.click(screen.getByText('Set'))],
		['becomes disabled', (disabled) => <DateInput name="f" disabled={disabled} />, () => {}],
	])('drops the refusal of a hidden field that %s', async (_, control, change) => {
		const onSubmit = vi.fn()

		const form = (mode: 'visible' | 'hidden', disabled: boolean) => (
			<Form<{ f?: Date }> defaultValues={{ f: undefined }} onSubmit={onSubmit}>
				<Activity mode={mode}>{control(disabled)}</Activity>
				<SetDay />
			</Form>
		)

		const { container, rerender } = renderUI(form('visible', false))

		enter('02/30/2026')

		rerender(form('hidden', false))

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		rerender(form('hidden', true))

		// The end of the refusal waits for a microtask after the commit.
		await act(async () => change())

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('drops the refusal of a hidden field of a row at a value from another part of the form', async () => {
		const onSubmit = vi.fn()

		function SetRowDay() {
			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.setValue('stops.0.day', day)}>
					Set
				</button>
			)
		}

		const form = (mode: 'visible' | 'hidden') => (
			<Form<{ stops: { day?: Date }[] }> defaultValues={{ stops: [{}] }} onSubmit={onSubmit}>
				<Activity mode={mode}>
					<DateInput name="stops.0.day" />
				</Activity>
				<SetRowDay />
			</Form>
		)

		const { container, rerender } = renderUI(form('visible'))

		enter('05/01/20')

		rerender(form('hidden'))

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('button'))

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it.each(['visible', 'hidden'] as const)(
		'refuses after a reset that keeps the refused text of a %s field',
		async (mode) => {
			const onSubmit = vi.fn()

			const form = (current: 'visible' | 'hidden') => (
				<Form defaultValues={{ f: '01/20' }} onSubmit={onSubmit}>
					<Activity mode={current}>
						<CreditCardInputExpiry name="f" />
					</Activity>
				</Form>
			)

			const { container, rerender } = renderUI(form('visible'))

			const input = screen.getByRole('textbox')

			fireEvent.blur(input)

			rerender(form(mode))

			fireEvent.reset(getSlot(container, 'form'))

			expect(input).toBeInvalid()

			await submit(container)

			expect(onSubmit).not.toHaveBeenCalled()
		},
	)

	it('refuses for a hidden field that is disabled and enabled again', async () => {
		const onSubmit = vi.fn()

		const form = (mode: 'visible' | 'hidden', disabled: boolean) => (
			<Form<{ f?: Date }> defaultValues={{ f: day }} onSubmit={onSubmit}>
				<Activity mode={mode}>
					<DateInput name="f" disabled={disabled} />
				</Activity>
			</Form>
		)

		const { container, rerender } = renderUI(form('visible', false))

		enter('05/01/20')

		rerender(form('hidden', false))

		await act(async () => rerender(form('hidden', true)))

		await act(async () => rerender(form('hidden', false)))

		await submit(container)

		expect(onSubmit).not.toHaveBeenCalled()

		// The unmount of a hidden field still ends its refusal.
		await act(async () =>
			rerender(
				<Form<{ f?: Date }> defaultValues={{ f: day }} onSubmit={onSubmit}>
					{null}
				</Form>,
			),
		)

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()
	})
})
