import { createRef, useState } from 'react'
import { beforeEach, describe, expect, vi } from 'vitest'
import type { DatePickerProps } from '../../components/date-picker'
import { DatePicker } from '../../components/date-picker'
import { Field, Label } from '../../components/fieldset'
import { Form, FormGuard } from '../../modules/form'
import { UIProvider } from '../../providers/ui'
import { act, fireEvent, renderUI, screen, setupUser } from '../helpers'
import { axe } from '../helpers/axe'
import { it } from '../helpers/fake-clock'
import { stubMatchMedia } from '../helpers/stub-match-media'

type RangeProps = Omit<Extract<DatePickerProps, { range: true }>, 'range'>

const DEC_28 = new Date(2026, 11, 28)

const JAN_3 = new Date(2027, 0, 3)

const JAN_9 = new Date(2027, 0, 9)

const start = () => screen.getByRole('textbox', { name: 'Dates Start' })

const end = () => screen.getByRole('textbox', { name: 'Dates End' })

const day = (name: RegExp) => screen.getByRole('option', { name })

// Renders the typed fields of a range in a Field, with a button that takes the focus from them.
function renderInputs(props: RangeProps = {}) {
	const user = setupUser()

	const view = renderUI(
		<>
			<Field>
				<Label>Dates</Label>
				<DatePicker range input {...props} />
			</Field>
			<button type="button">After</button>
		</>,
	)

	return { ...view, user }
}

// The calendar button of one field, also while the open dialog hides the fields.
const calendarButton = (field: 'Start' | 'End', name = 'Open calendar') =>
	screen.getByRole('button', { name, description: field, hidden: true })

async function openCalendar(user: ReturnType<typeof setupUser>, field: 'Start' | 'End') {
	await user.click(calendarButton(field))
}

describe('DatePicker range input', () => {
	it('shows each end in a field that the Label names', async () => {
		const { container } = renderInputs({ defaultValue: [DEC_28, JAN_3] })

		expect(start()).toHaveValue('12/28/2026')

		expect(end()).toHaveValue('01/03/2027')

		expect(await axe(container)).toHaveNoViolations()
	})

	it('names the fields from aria-label with no Label', () => {
		renderUI(<DatePicker range input aria-label="Stay" />)

		expect(screen.getByRole('textbox', { name: 'Stay Start' })).toBeInTheDocument()

		expect(screen.getByRole('textbox', { name: 'Stay End' })).toBeInTheDocument()
	})

	it('gives the ref the start field', () => {
		const ref = createRef<HTMLInputElement>()

		renderInputs({ ref })

		expect(ref.current).toBe(start())
	})

	it('commits the range when the second field gets its date', async () => {
		const onValueChange = vi.fn()

		const { user } = renderInputs({ onValueChange })

		await user.type(start(), '12282026')

		expect(onValueChange).not.toHaveBeenCalled()

		await user.type(end(), '01032027')

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([DEC_28, JAN_3])
	})

	it('puts dates in the wrong order in order when the focus leaves the fields', async () => {
		const onValueChange = vi.fn()

		const { user } = renderInputs({ onValueChange })

		await user.type(start(), '01032027')

		await user.type(end(), '12282026')

		expect(onValueChange).toHaveBeenLastCalledWith([DEC_28, JAN_3])

		// The text does not move while the reader is in the fields.
		await user.click(start())

		expect(start()).toHaveValue('01/03/2027')

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(start()).toHaveValue('12/28/2026')

		expect(end()).toHaveValue('01/03/2027')
	})

	it('refuses the empty field when the focus leaves with one date', async () => {
		const { user } = renderInputs()

		await user.type(start(), '12282026')

		// A move to the other field is not the end of the entry.
		await user.click(end())

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(end()).toHaveAttribute('aria-invalid', 'true')

		expect(start()).not.toHaveAttribute('aria-invalid', 'true')

		expect(end()).toHaveAccessibleDescription('Enter a valid date (MM/DD/YYYY).')

		await user.type(end(), '01032027')

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')

		expect(screen.queryByText('Enter a valid date (MM/DD/YYYY).')).not.toBeInTheDocument()
	})

	it('refuses the start field when it is the empty one', async () => {
		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3] })

		await user.clear(start())

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(start()).toHaveAttribute('aria-invalid', 'true')

		expect(end()).toHaveValue('01/03/2027')
	})

	it('shows one message when the other field holds text that is no date', async () => {
		const { user } = renderInputs()

		await user.type(start(), '12282026')

		await user.type(end(), '01')

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(screen.getAllByText('Enter a valid date (MM/DD/YYYY).')).toHaveLength(1)
	})

	it('changes the start with one press from the start field', async () => {
		const onValueChange = vi.fn()

		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3], onValueChange })

		await openCalendar(user, 'Start')

		expect(day(/December 28/)).toHaveFocus()

		await user.click(day(/December 7,/))

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([new Date(2026, 11, 7), JAN_3])

		expect(start()).toHaveValue('12/07/2026')

		expect(end()).toHaveValue('01/03/2027')

		expect(start()).toHaveFocus()
	})

	it('changes the end with one press from the end field', async () => {
		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3] })

		await openCalendar(user, 'End')

		expect(day(/January 3,/)).toHaveFocus()

		await user.click(day(/January 9,/))

		expect(start()).toHaveValue('12/28/2026')

		expect(end()).toHaveValue('01/09/2027')

		expect(end()).toHaveFocus()
	})

	it('puts the range in order when the start moves past the end', async () => {
		const { user } = renderInputs({ defaultValue: [JAN_3, JAN_9] })

		await openCalendar(user, 'Start')

		await user.click(day(/January 20,/))

		expect(start()).toHaveValue('01/09/2027')

		expect(end()).toHaveValue('01/20/2027')
	})

	it('keeps the range as it is until a hover previews the moved end', async () => {
		const { user } = renderInputs({ defaultValue: [JAN_3, JAN_9] })

		await openCalendar(user, 'End')

		const selected = () => screen.getAllByRole('option', { selected: true }).length

		expect(selected()).toBe(7)

		await user.hover(day(/January 20,/))

		expect(selected()).toBe(7)

		await user.keyboard('{Escape}')

		expect(end()).toHaveValue('01/09/2027')
	})

	it('completes the range with one press when the other field holds the only date', async () => {
		const { user } = renderInputs()

		await user.type(start(), '12282026')

		await openCalendar(user, 'End')

		expect(day(/December 28/)).toHaveFocus()

		await user.click(day(/December 30/))

		expect(start()).toHaveValue('12/28/2026')

		expect(end()).toHaveValue('12/30/2026')
	})

	it('moves the open calendar to the other end, and closes it from its own button', async () => {
		const onOpenChange = vi.fn()

		const { user } = renderInputs({
			defaultValue: [new Date(2026, 5, 15), JAN_3],
			onOpenChange,
		})

		await openCalendar(user, 'Start')

		expect(calendarButton('Start', 'Close calendar')).toBeExpanded()

		await openCalendar(user, 'End')

		expect(day(/January 3,/)).toHaveFocus()

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		await user.click(calendarButton('End', 'Close calendar'))

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it.each([
		['a click', (user: ReturnType<typeof setupUser>) => openCalendar(user, 'End')],
		[
			'Enter on the button',
			(user) => {
				act(() => calendarButton('End').focus())

				return user.keyboard('{Enter}')
			},
		],
		['ArrowDown', (user) => user.keyboard('{ArrowDown}')],
	])('shows no error while %s opens the calendar with one date', async (_name, open) => {
		const { user } = renderInputs()

		await user.type(start(), '12282026')

		await open(user)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		expect(screen.queryByText('Enter a valid date (MM/DD/YYYY).')).not.toBeInTheDocument()
	})

	it('opens on the lone date of the field itself, and takes two presses', async () => {
		const { user } = renderInputs()

		await user.type(start(), '03152027')

		await user.keyboard('{ArrowDown}')

		expect(day(/March 15,/)).toHaveFocus()

		expect(day(/March 15,/)).toHaveAttribute('aria-selected', 'true')

		await user.click(day(/March 18,/))

		expect(screen.getAllByRole('option', { selected: true })).toEqual([day(/March 18,/)])

		await user.click(day(/March 20,/))

		expect(start()).toHaveValue('03/18/2027')

		expect(end()).toHaveValue('03/20/2027')
	})

	it('moves the start after a finished range while the owner keeps the calendar open', async ({
		clock,
	}) => {
		clock.set(new Date(2026, 11, 25, 12))

		const onValueChange = vi.fn()

		const { user } = renderInputs({ open: true, onValueChange })

		await user.click(day(/December 12,/))

		await user.click(day(/December 14,/))

		await openCalendar(user, 'Start')

		await user.click(day(/December 10,/))

		expect(onValueChange).toHaveBeenLastCalledWith([new Date(2026, 11, 10), new Date(2026, 11, 14)])
	})

	it('takes two presses after the field with the only date takes over the open calendar', async () => {
		const { user } = renderInputs()

		await user.type(start(), '03152027')

		await openCalendar(user, 'End')

		await openCalendar(user, 'Start')

		expect(day(/March 15,/)).toHaveFocus()

		await user.click(day(/March 18,/))

		await user.click(day(/March 20,/))

		expect(start()).toHaveValue('03/18/2027')

		expect(end()).toHaveValue('03/20/2027')
	})

	it('moves the end again after a press while the owner keeps the calendar open', async () => {
		const onValueChange = vi.fn()

		const { user } = renderInputs({ open: true, defaultValue: [JAN_3, JAN_9], onValueChange })

		await openCalendar(user, 'Start')

		// The day that the field holds already is a press too.
		await user.click(day(/January 3,/))

		await user.click(day(/January 5,/))

		expect(onValueChange).toHaveBeenLastCalledWith([new Date(2027, 0, 5), JAN_9])
	})

	it('drops a lone date when the calendar gives a range, also after a clear', async () => {
		const { user } = renderInputs({ footer: true })

		await user.type(start(), '12282026')

		await openCalendar(user, 'Start')

		await user.click(screen.getAllByRole('option')[4] as HTMLElement)

		await user.click(screen.getAllByRole('option')[6] as HTMLElement)

		expect(end()).not.toHaveValue('')

		await openCalendar(user, 'End')

		await user.click(screen.getByRole('button', { name: 'Clear selection' }))

		expect(start()).toHaveValue('')

		expect(end()).toHaveValue('')
	})

	it('clears one field, and refuses it only when the focus leaves', async () => {
		const onValueChange = vi.fn()

		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3], onValueChange })

		// A blur first closes the entry, so the clear must open it again.
		await user.click(end())

		await user.click(screen.getByRole('button', { name: 'After' }))

		await user.click(screen.getByRole('button', { name: 'Clear end date' }))

		expect(onValueChange).toHaveBeenLastCalledWith(null)

		expect(start()).toHaveValue('12/28/2026')

		expect(end()).toHaveValue('')

		expect(end()).toHaveFocus()

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')

		await user.keyboard('01092027')

		expect(onValueChange).toHaveBeenLastCalledWith([DEC_28, JAN_9])

		await user.click(screen.getByRole('button', { name: 'Clear start date' }))

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(start()).toHaveAttribute('aria-invalid', 'true')

		expect(end()).toHaveValue('01/09/2027')
	})

	it('puts the range back on a blur when the owner refuses the clear', async () => {
		const { user } = renderInputs({ value: [DEC_28, JAN_3] })

		await user.click(screen.getByRole('button', { name: 'Clear end date' }))

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(end()).toHaveValue('01/03/2027')

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')
	})

	it('takes no error when a clear empties the two fields', async () => {
		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3] })

		await user.click(screen.getByRole('button', { name: 'Clear start date' }))

		await user.click(screen.getByRole('button', { name: 'Clear end date' }))

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(start()).not.toHaveAttribute('aria-invalid', 'true')

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')
	})

	it('names each clear button after its field, and drops them with clearable={false}', () => {
		const { unmount } = renderInputs({ clearable: { label: 'Remove' } })

		expect(screen.getByRole('button', { name: 'Remove Start' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Remove End' })).toBeInTheDocument()

		unmount()

		renderInputs({ clearable: false, defaultValue: [DEC_28, JAN_3] })

		expect(screen.queryByRole('button', { name: /^Clear/ })).not.toBeInTheDocument()
	})

	it('reads the text in the given format', async () => {
		const onValueChange = vi.fn()

		const { user } = renderInputs({ format: 'YYYY-MM-DD', onValueChange })

		await user.type(start(), '20261228')

		await user.type(end(), '20270103')

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([DEC_28, JAN_3])
	})

	it('refuses the empty field after Enter, and after the calendar closes with no pick', async () => {
		const { user } = renderInputs()

		await user.type(start(), '12282026{Enter}')

		expect(end()).toHaveAttribute('aria-invalid', 'true')

		await user.type(start(), '{Backspace}6')

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')

		await openCalendar(user, 'Start')

		await user.keyboard('{Escape}')

		expect(end()).toHaveAttribute('aria-invalid', 'true')
	})

	it('lets an explicit invalid win over the refusal of the empty field', async () => {
		const { user } = renderInputs({ invalid: false })

		await user.type(start(), '12282026{Enter}')

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')
	})

	it('leaves the Enter that confirms an input method to that method', async () => {
		const { user } = renderInputs()

		await user.type(start(), '12282026')

		fireEvent.keyDown(start(), { key: 'Enter', isComposing: true })

		expect(end()).not.toHaveAttribute('aria-invalid', 'true')
	})

	it('refuses the empty field when the blur itself completes the other date', async () => {
		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3] })

		await user.clear(end())

		await user.type(start(), '{Backspace}', { initialSelectionStart: 1, initialSelectionEnd: 1 })

		await user.click(screen.getByRole('button', { name: 'After' }))

		expect(start()).toHaveValue('02/28/2026')

		expect(end()).toHaveAttribute('aria-invalid', 'true')
	})

	it('opens the calendar with ArrowDown, and leaves Enter to the field', async () => {
		const { user } = renderInputs()

		await user.click(start())

		await user.keyboard('{Enter}')

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	it('changes the end of the field where ArrowDown opens the calendar', async () => {
		const { user } = renderInputs({ defaultValue: [JAN_3, JAN_9] })

		await user.click(start())

		await user.keyboard('{ArrowDown}')

		expect(day(/January 3,/)).toHaveFocus()

		await user.keyboard('{ArrowRight}{Enter}')

		expect(start()).toHaveValue('01/04/2027')

		await user.click(end())

		await user.keyboard('{ArrowDown}{ArrowRight}{Enter}')

		expect(end()).toHaveValue('01/10/2027')
	})

	it('locks the two fields and the calendar buttons while readOnly', () => {
		renderInputs({ readOnly: true, defaultValue: [DEC_28, JAN_3] })

		expect(start()).toHaveAttribute('readonly')

		expect(end()).toHaveAttribute('readonly')

		expect(calendarButton('Start')).toHaveAttribute('aria-disabled', 'true')

		expect(calendarButton('End')).toHaveAttribute('aria-disabled', 'true')
	})

	it('closes a controlled calendar from its button while readOnly', async () => {
		const onOpenChange = vi.fn()

		const { user } = renderInputs({
			readOnly: true,
			open: true,
			onOpenChange,
			defaultValue: [DEC_28, JAN_3],
		})

		await user.click(calendarButton('End', 'Close calendar'))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('keeps the first press when the button of the other field takes over', async ({ clock }) => {
		clock.set(new Date(2026, 11, 25, 12))

		const { user } = renderInputs()

		await openCalendar(user, 'Start')

		const days = screen.getAllByRole('option')

		await user.click(days[4] as HTMLElement)

		await openCalendar(user, 'End')

		await openCalendar(user, 'Start')

		await openCalendar(user, 'End')

		expect(days[4]).toHaveFocus()

		await user.click(days[8] as HTMLElement)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		expect(start()).toHaveValue('12/05/2026')

		expect(end()).toHaveValue('12/09/2026')
	})

	it('keeps the first press over the lone date of a field, after each change of the field', async () => {
		const { user } = renderInputs()

		await user.type(end(), '12302026')

		await openCalendar(user, 'End')

		await user.click(screen.getAllByRole('option')[4] as HTMLElement)

		const picked = screen.getAllByRole('option')[4] as HTMLElement

		await openCalendar(user, 'Start')

		await openCalendar(user, 'End')

		expect(picked).toHaveFocus()

		await user.click(screen.getAllByRole('option')[8] as HTMLElement)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('moves the end that stays when the owner refuses the clear of the other', async () => {
		const onValueChange = vi.fn()

		const { user } = renderInputs({ value: [JAN_3, JAN_9], onValueChange })

		await user.click(screen.getByRole('button', { name: 'Clear start date' }))

		await openCalendar(user, 'End')

		await openCalendar(user, 'Start')

		await user.click(day(/January 20,/))

		expect(onValueChange).toHaveBeenLastCalledWith([JAN_9, new Date(2027, 0, 20)])
	})

	it.each([
		['a click', (user: ReturnType<typeof setupUser>) => openCalendar(user, 'Start')],
		['ArrowDown', (user) => user.keyboard('{ArrowDown}')],
	])('commits a partial entry before %s opens the calendar', async (_name, open) => {
		const { user } = renderInputs({ defaultValue: [new Date(2027, 5, 10), new Date(2027, 6, 3)] })

		await user.click(start())

		await user.keyboard('{Home}{Delete}')

		expect(start()).not.toHaveValue('06/10/2027')

		await open(user)

		expect(start()).toHaveValue('06/10/2027')

		expect(day(/June 10,/)).toHaveFocus()

		await user.click(day(/June 20,/))

		expect(start()).toHaveValue('06/20/2027')

		expect(end()).toHaveValue('07/03/2027')
	})

	it('opens on the dates in day order after the reader types them in the wrong order', async () => {
		const { user } = renderInputs()

		await user.type(end(), '01032027')

		await user.type(start(), '03152027')

		await openCalendar(user, 'End')

		expect(end()).toHaveValue('03/15/2027')

		expect(day(/March 15,/)).toHaveFocus()
	})

	it('keeps a date that the reader types in the other field while the calendar is open', async () => {
		const { user } = renderInputs({ defaultValue: [JAN_3, JAN_9] })

		const field = start()

		await openCalendar(user, 'End')

		fireEvent.change(field, { target: { value: '01/05/2027' } })

		await user.click(day(/January 20,/))

		expect(start()).toHaveValue('01/05/2027')

		expect(end()).toHaveValue('01/20/2027')
	})

	it('shows a date that the reader types in the field that opened the calendar', async () => {
		const { user } = renderInputs({ defaultValue: [JAN_3, JAN_9] })

		const field = end()

		await openCalendar(user, 'End')

		await user.unhover(day(/January 9,/))

		fireEvent.change(field, { target: { value: '01/05/2027' } })

		expect(screen.getAllByRole('option', { selected: true })).toHaveLength(3)
	})

	it('takes two presses after the reader clears the other field in the open calendar', async () => {
		const { user } = renderInputs({ defaultValue: [JAN_3, JAN_9] })

		const field = start()

		await openCalendar(user, 'End')

		fireEvent.change(field, { target: { value: '' } })

		await user.click(day(/January 20,/))

		await user.click(day(/January 22,/))

		expect(start()).toHaveValue('01/20/2027')

		expect(end()).toHaveValue('01/22/2027')
	})

	it('gives the dialog the focus when the other end shows no enabled day', async () => {
		const { user } = renderInputs({
			defaultValue: [new Date(2026, 5, 10), DEC_28],
			max: new Date(2026, 7, 31),
		})

		await openCalendar(user, 'Start')

		await openCalendar(user, 'End')

		expect(screen.getByRole('dialog')).toHaveFocus()
	})

	it('focuses a day that can take the focus when the end is past max', async () => {
		const { user } = renderInputs({
			defaultValue: [JAN_3, JAN_9],
			max: new Date(2027, 0, 5),
		})

		await openCalendar(user, 'End')

		expect(day(/January 3,/)).toHaveFocus()
	})
})

describe('DatePicker range input + Form', () => {
	function renderForm(span?: [Date, Date]) {
		const onSubmit = vi.fn()

		const user = setupUser()

		renderUI(
			<UIProvider>
				<Form defaultValues={{ span }} onSubmit={onSubmit}>
					<FormGuard />
					<Field>
						<Label>Dates</Label>
						<DatePicker range input name="span" />
					</Field>
					<button type="submit">Submit</button>
					<button type="reset">Reset</button>
				</Form>
			</UIProvider>,
		)

		const submit = () => user.click(screen.getByRole('button', { name: 'Submit' }))

		return { user, onSubmit, submit }
	}

	it('refuses a submit with one date, and submits the range after the other', async () => {
		const { user, onSubmit, submit } = renderForm()

		await user.type(start(), '12282026')

		await submit()

		expect(onSubmit).not.toHaveBeenCalled()

		expect(end()).toHaveFocus()

		// The error of the form field is the error of the empty field only.
		expect(end()).toHaveAttribute('aria-invalid', 'true')

		expect(start()).not.toHaveAttribute('aria-invalid', 'true')

		await user.type(end(), '01032027')

		await submit()

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ span: [DEC_28, JAN_3] })
	})

	it('keeps the other date when the reader clears one of the two', async () => {
		const { user, onSubmit, submit } = renderForm([DEC_28, JAN_3])

		await user.click(screen.getByRole('button', { name: 'Clear end date' }))

		expect(start()).toHaveValue('12/28/2026')

		await submit()

		expect(onSubmit).not.toHaveBeenCalled()

		expect(start()).toHaveValue('12/28/2026')

		expect(end()).toHaveAttribute('aria-invalid', 'true')
	})

	it('binds the name of its Field once, and shows one error', async () => {
		const onSubmit = vi.fn()

		const user = setupUser()

		renderUI(
			<Form defaultValues={{ span: [DEC_28, JAN_3] }} onSubmit={onSubmit}>
				<Field name="span" required>
					<Label>Dates</Label>
					<DatePicker range input />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		expect(start()).toHaveValue('12/28/2026')

		await user.click(screen.getByRole('button', { name: 'Clear end date' }))

		const submit = screen.getByRole('button', { name: 'Submit' })

		await user.click(submit)

		expect(onSubmit).not.toHaveBeenCalled()

		expect(start()).toHaveValue('12/28/2026')

		expect(end()).toHaveFocus()

		expect(screen.getAllByText('Enter a valid date (MM/DD/YYYY).')).toHaveLength(1)

		expect(screen.queryByText('Fill in this field.')).not.toBeInTheDocument()

		await user.keyboard('01092027')

		await user.click(submit)

		expect(onSubmit.mock.lastCall?.[0]).toEqual({ span: [DEC_28, JAN_9] })
	})

	it('marks only the field with the text that is no date after a refused submit', async () => {
		const { user, onSubmit, submit } = renderForm()

		await user.type(start(), '12282026')

		await user.type(end(), '02312027')

		await submit()

		expect(onSubmit).not.toHaveBeenCalled()

		expect(end()).toHaveAttribute('aria-invalid', 'true')

		expect(start()).not.toHaveAttribute('aria-invalid', 'true')
	})

	it('refuses a submit with Enter in the filled field', async () => {
		const { user, onSubmit } = renderForm()

		await user.type(start(), '12282026{Enter}')

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('counts a lone date as an unsaved edit', async () => {
		const { user } = renderForm()

		// `FormGuard` holds the unload while the form has an unsaved edit.
		const holdsUnload = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

		expect(holdsUnload()).toBe(false)

		await user.type(start(), '12282026')

		expect(holdsUnload()).toBe(true)
	})

	it('drops a lone date on a reset', async () => {
		const { user, onSubmit, submit } = renderForm()

		await user.type(start(), '12282026')

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		expect(start()).toHaveValue('')

		await submit()

		expect(onSubmit).toHaveBeenCalled()
	})

	it('puts the range back on a reset', async () => {
		const { user } = renderForm([DEC_28, JAN_3])

		await user.clear(end())

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		expect(end()).toHaveValue('01/03/2027')
	})
})

describe('DatePicker range months', () => {
	beforeEach(() => {
		stubMatchMedia((query) => !query.includes('width'))
	})

	it.each(['Start', 'End'] as const)('shows the two ends from the %s field', async (field) => {
		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3] })

		await openCalendar(user, field)

		expect(screen.getAllByRole('listbox').map((month) => month.ariaLabel)).toEqual([
			'December 2026',
			'January 2027',
		])

		expect(day(/January 3,/)).toHaveAttribute('aria-selected', 'true')
	})

	it('opens on the month of the end when the month of the start is too far', async () => {
		const { user } = renderInputs({ defaultValue: [new Date(2026, 5, 15), JAN_3] })

		await openCalendar(user, 'End')

		expect(screen.getAllByRole('listbox').map((month) => month.ariaLabel)).toEqual([
			'January 2027',
			'February 2027',
		])
	})

	it('shows only the month of the end where two do not fit', async () => {
		stubMatchMedia((query) => query.includes('width < '))

		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3] })

		await openCalendar(user, 'End')

		expect(screen.getByRole('listbox')).toHaveAccessibleName('January 2027')
	})

	it('shows the last month of the calendar alone', async () => {
		const { user } = renderInputs({ defaultValue: [JAN_3, new Date(9999, 11, 31)] })

		await openCalendar(user, 'End')

		expect(screen.getByRole('listbox')).toHaveAccessibleName('December 9999')

		expect(screen.getAllByRole('option')).toHaveLength(31)
	})

	it('moves the focus across the two months, and steps the view after them', async () => {
		const onMonthChange = vi.fn()

		const { user } = renderInputs({ defaultValue: [DEC_28, JAN_3], onMonthChange })

		await openCalendar(user, 'Start')

		await user.keyboard('{ArrowDown}')

		expect(day(/January 4,/)).toHaveFocus()

		await user.keyboard('{ArrowUp}')

		expect(day(/December 28/)).toHaveFocus()

		await user.keyboard('{PageDown}')

		expect(day(/January 28/)).toHaveFocus()

		expect(onMonthChange).not.toHaveBeenCalled()

		await user.keyboard('{PageDown}')

		expect(day(/February 28/)).toHaveFocus()

		expect(onMonthChange).toHaveBeenCalledOnce()
	})

	it('keeps the Tab stop on the selected day, not on today in the first month', async ({
		clock,
	}) => {
		clock.set(new Date(2026, 11, 25, 12))

		const { user } = renderInputs({ defaultValue: [JAN_3, JAN_9] })

		await openCalendar(user, 'Start')

		await user.click(screen.getByRole('button', { name: 'Previous month' }))

		const stops = screen.getAllByRole('option').filter((option) => option.tabIndex === 0)

		expect(stops).toEqual([day(/January 3,/)])
	})

	it('keeps the view when a pick starts in the second month', async () => {
		const onValueChange = vi.fn()

		const user = setupUser()

		renderUI(
			<DatePicker
				range
				aria-label="Dates"
				defaultValue={[DEC_28, JAN_3]}
				onValueChange={onValueChange}
			/>,
		)

		await user.click(screen.getByRole('combobox', { name: 'Dates' }))

		await user.click(day(/January 9,/))

		expect(screen.getByRole('listbox', { name: 'December 2026' })).toBeInTheDocument()

		await user.click(day(/December 28/))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([DEC_28, JAN_9])
	})
})

describe('DatePicker range with an open that its owner controls', () => {
	it('starts a new range when the owner opens the calendar after a field did', async () => {
		const onValueChange = vi.fn()

		function Owner() {
			const [open, setOpen] = useState(false)

			return (
				<>
					<button type="button" onClick={() => setOpen(true)}>
						Edit dates
					</button>
					<Field>
						<Label>Dates</Label>
						<DatePicker
							range
							input
							open={open}
							onOpenChange={setOpen}
							defaultValue={[JAN_3, JAN_9]}
							onValueChange={onValueChange}
						/>
					</Field>
				</>
			)
		}

		const user = setupUser()

		renderUI(<Owner />)

		await openCalendar(user, 'End')

		await user.keyboard('{Escape}')

		await user.click(screen.getByRole('button', { name: 'Edit dates' }))

		await user.click(day(/January 20,/))

		expect(onValueChange).not.toHaveBeenCalled()

		await user.click(day(/January 22,/))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([
			new Date(2027, 0, 20),
			new Date(2027, 0, 22),
		])
	})

	it('keeps the view and the focus when a Form takes the range of an open calendar', async () => {
		const onMonthChange = vi.fn()

		const user = setupUser()

		renderUI(
			<Form defaultValues={{ span: [JAN_3, JAN_9] }} onSubmit={vi.fn()}>
				<DatePicker range name="span" aria-label="Dates" open onMonthChange={onMonthChange} />
			</Form>,
		)

		await user.click(screen.getByRole('button', { name: 'Next month' }))

		await user.click(screen.getByRole('button', { name: 'Next month' }))

		onMonthChange.mockClear()

		await user.click(day(/March 12,/))

		await user.click(day(/March 14,/))

		expect(day(/March 14,/)).toHaveFocus()

		expect(onMonthChange).not.toHaveBeenCalled()
	})

	it('starts a new range after a finished one while the owner keeps the calendar open', async () => {
		const onValueChange = vi.fn()

		const user = setupUser()

		renderUI(
			<DatePicker
				range
				aria-label="Dates"
				open
				defaultValue={[JAN_3, JAN_9]}
				onValueChange={onValueChange}
			/>,
		)

		await user.click(day(/January 12,/))

		await user.click(day(/January 14,/))

		await user.click(day(/January 20,/))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([
			new Date(2027, 0, 12),
			new Date(2027, 0, 14),
		])

		expect(screen.getAllByRole('option', { selected: true })).toEqual([day(/January 20,/)])

		await user.click(day(/January 22,/))

		expect(onValueChange).toHaveBeenLastCalledWith([new Date(2027, 0, 20), new Date(2027, 0, 22)])
	})
})
