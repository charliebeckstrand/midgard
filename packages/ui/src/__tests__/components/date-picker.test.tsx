import type { ReactElement } from 'react'
import { createRef, useState } from 'react'
import { describe, expect, vi } from 'vitest'
import { Control } from '../../components/control'
import type { DatePickerProps } from '../../components/date-picker'
import { DatePicker } from '../../components/date-picker'
import { DatePickerCalendarButton } from '../../components/date-picker/date-picker-calendar-button'
import { useDatePickerState } from '../../components/date-picker/use-date-picker-state'
import { Description, Field, Label } from '../../components/fieldset'
import { Form } from '../../modules/form'
import { GlassProvider } from '../../providers/glass'
import { LocaleProvider } from '../../providers/locale'
import {
	act,
	ariaTarget,
	bySlot,
	createEvent,
	fireEvent,
	getSlot,
	renderUI,
	screen,
	setupUser,
	within,
} from '../helpers'
import { axe } from '../helpers/axe'
import { it } from '../helpers/fake-clock'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'
import { expectAnnouncement } from '../helpers/live-region'
import { stubMatchMedia } from '../helpers/stub-match-media'

// A narrow viewport with a mouse, where the popover of a range shows one month.
const isNarrow = (query: string) => query.includes('width < ') && !query.includes('hover')

// The footer Clear and the trigger clear share the "Clear selection" name; scope
// footer-clear queries to the popover toolbar so the closed trigger's clear (now
// on by default) doesn't make the match ambiguous.
function footerClear() {
	return within(screen.getByRole('toolbar', { name: 'Date picker actions' })).getByRole('button', {
		name: 'Clear selection',
	})
}

// The day cell of the shown month with this day number. It throws when the
// calendar shows no such cell.
function findDay(day: number) {
	const found = screen.getAllByRole('option').find((b) => b.textContent?.trim() === String(day))

	if (!found) throw new Error(`day ${day} cell not found`)

	return found
}

// Renders a picker with `props`, and opens it with a click on the trigger.
async function openPicker(props: DatePickerProps = {}) {
	const user = setupUser()

	const view = renderUI(<DatePicker {...props} />)

	const button = getSlot<HTMLButtonElement>(view.container, 'datepicker-button')

	await user.click(button)

	return { ...view, user, button }
}

// Renders an input-mode picker with `props`, and opens it with the calendar
// button. By default, the picker is on 15 June 2025.
async function openInputPicker(
	props: Extract<DatePickerProps, { range?: false; relative?: false }> = {
		defaultValue: new Date(2025, 5, 15),
	},
) {
	const user = setupUser()

	const view = renderUI(<DatePicker {...props} input />)

	const input = getSlot<HTMLInputElement>(view.container, 'datepicker-input')

	await user.click(screen.getByRole('button', { name: 'Open calendar' }))

	return { ...view, user, input }
}

type DatePickerApi = ReturnType<typeof useDatePickerState>

// Drives the close path with an explicit floating-ui reason via a real React ref,
// which populates the reference node the focus effect reads. The input stands
// in for a typeable reference (input-mode DatePicker): focus held there at
// close must not be yanked to the button the restore would otherwise pick.
function CloseReasonHarness({ apiRef }: { apiRef: { current: DatePickerApi | null } }) {
	const state = useDatePickerState({})

	apiRef.current = state

	return (
		// The reference is a wrapper, so the focus goes back to its first tab stop.
		<div ref={state.setReference}>
			<button type="button" data-slot="harness-trigger">
				Trigger
			</button>
			<input aria-label="Harness input" data-slot="harness-input" />
		</div>
	)
}

// Controlled usage: the parent holds `Date | undefined` and clears by passing
// `value={undefined}` back. Asserts the field stays controlled on clear and
// does not resurface the stale value.
function ControlledDatePicker() {
	const [date, setDate] = useState<Date | null>(null)

	return <DatePicker value={date} onValueChange={setDate} />
}

/** The single and the range variants, for the cases that both variants share. */
const pickers: [string, DatePickerProps][] = [
	['single', {}],
	['range', { range: true }],
]

describe('DatePicker', () => {
	// The range variant threads aria-label through to the same trigger. The
	// placeholder is not a programmatic name.
	// A combobox takes no name from its content, so the placeholder does not name it.
	it.for(pickers)('names an unlabelled %s trigger "Date"', ([, variant]) => {
		renderUI(<DatePicker {...variant} />)

		expect(screen.getByRole('combobox', { name: 'Date' })).toBeInTheDocument()
	})

	it('drops the fallback name when a Field label names the trigger', async () => {
		renderUI(
			<Field>
				<Label>Due date</Label>
				<DatePicker />
			</Field>,
		)

		const trigger = await screen.findByRole('combobox', { name: 'Due date' })

		expect(trigger).not.toHaveAttribute('aria-label')
	})

	it('takes its name from a Field label over its aria-label, as ColorPicker does', async () => {
		renderUI(
			<Field>
				<Label>Due date</Label>
				<DatePicker aria-label="Deadline" />
			</Field>,
		)

		const trigger = await screen.findByRole('combobox', { name: 'Due date' })

		expect(trigger).not.toHaveAttribute('aria-label')
	})

	it.for(pickers)('names the %s trigger via aria-label for unwrapped pickers', ([, variant]) => {
		renderUI(<DatePicker {...variant} aria-label="Due date" />)

		expect(screen.getByRole('combobox', { name: 'Due date' })).toBeInTheDocument()
	})

	it.for<[string, DatePickerProps]>([
		...pickers,
		['relative', { relative: true }],
		['clearable single', { clearable: true }],
		['clearable range', { range: true, clearable: true }],
		['clearable relative', { relative: true, clearable: true }],
	])('renders its prefix before the %s trigger', ([, variant]) => {
		const { container } = renderUI(<DatePicker {...variant} prefix={<span>Expired</span>} />)

		const prefix = getSlot(container, 'prefix')

		expect(prefix).toHaveTextContent('Expired')

		expect(prefix.compareDocumentPosition(getSlot(container, 'datepicker-button'))).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		)
	})

	it('opens the calendar on a press on the prefix', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker prefix={<span>Expired</span>} />)

		await user.click(getSlot(container, 'prefix'))

		expect(screen.getByRole('combobox')).toBeExpanded()
	})

	it('stays closed on a press on the prefix while disabled', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker disabled prefix={<span>Expired</span>} />)

		await user.click(getSlot(container, 'prefix'))

		expect(screen.getByRole('combobox')).toBeCollapsed()
	})

	it('renders trigger button', () => {
		const { container } = renderUI(<DatePicker />)

		const button = bySlot(container, 'datepicker-button')

		expect(button).toBeInTheDocument()

		expect(button?.tagName).toBe('BUTTON')
	})

	it.for<[string, string, DatePickerProps]>([
		['shows placeholder text', 'Pick a date', {}],
		['renders trigger with range placeholder', 'Pick dates', { range: true }],
	])('%s', ([, placeholder, variant]) => {
		const { container } = renderUI(<DatePicker {...variant} placeholder={placeholder} />)

		expect(container.textContent).toContain(placeholder)
	})

	it.for(pickers)('disables the %s trigger when disabled', ([, variant]) => {
		const { container } = renderUI(<DatePicker {...variant} disabled />)

		const button = bySlot(container, 'datepicker-button')

		expect(button).toBeDisabled()
	})

	it('inherits disabled from an enclosing Control', () => {
		const { container } = renderUI(
			<Control disabled>
				<DatePicker />
			</Control>,
		)

		expect(bySlot(container, 'datepicker-button')).toBeDisabled()
	})

	it('lets an explicit disabled={false} win over a disabled Control', () => {
		const { container } = renderUI(
			<Control disabled>
				<DatePicker disabled={false} />
			</Control>,
		)

		expect(bySlot(container, 'datepicker-button')).toBeEnabled()
	})

	// The calendar takes the resolved state of the picker, not the Control.
	it('lets an explicit readOnly={false} pick a day under a read-only Control', async () => {
		const onValueChange = vi.fn()

		const user = setupUser()

		const { container } = renderUI(
			<Control readOnly>
				<DatePicker
					readOnly={false}
					defaultValue={new Date(2025, 5, 15)}
					onValueChange={onValueChange}
				/>
			</Control>,
		)

		await user.click(getSlot(container, 'datepicker-button'))

		await user.click(findDay(20))

		expect(onValueChange).toHaveBeenCalledTimes(1)
	})

	it('lets an explicit readOnly={false} pick a range under a read-only Control', async () => {
		const onValueChange = vi.fn()

		const user = setupUser()

		const { container } = renderUI(
			<Control readOnly>
				<DatePicker
					range
					readOnly={false}
					defaultValue={[new Date(2025, 5, 15), new Date(2025, 5, 18)]}
					onValueChange={onValueChange}
				/>
			</Control>,
		)

		await user.click(getSlot(container, 'datepicker-button'))

		await user.click(findDay(20))

		await user.click(findDay(22))

		expect(onValueChange).toHaveBeenCalledTimes(1)
	})

	it('lets an explicit disabled={false} enable the range days under a disabled Control', async () => {
		stubMatchMedia(isNarrow)

		const user = setupUser()

		const { container } = renderUI(
			<Control disabled>
				<DatePicker
					range
					disabled={false}
					defaultValue={[new Date(2025, 5, 15), new Date(2025, 5, 18)]}
				/>
			</Control>,
		)

		await user.click(getSlot(container, 'datepicker-button'))

		expect(findDay(20)).toBeEnabled()

		expect(screen.getByRole('listbox')).not.toHaveAttribute('aria-disabled')
	})

	it('marks the range listbox read-only from the readOnly prop', () => {
		stubMatchMedia(isNarrow)

		renderUI(
			<DatePicker range readOnly open value={[new Date(2025, 5, 15), new Date(2025, 5, 18)]} />,
		)

		expect(screen.getByRole('listbox')).toHaveAttribute('aria-readonly', 'true')
	})

	it('surfaces required state from an enclosing Control', () => {
		const { container } = renderUI(
			<Control required>
				<DatePicker />
			</Control>,
		)

		expect(bySlot(container, 'datepicker-button')).toHaveAttribute('aria-required', 'true')
	})

	it.for<[string, () => ReactElement, string]>([
		[
			'displays formatted date when value is set',
			() => <DatePicker value={new Date(2025, 0, 15)} />,
			'1/15/2025',
		],
		[
			'displays formatted range when value is set',
			() => <DatePicker range value={[new Date(2025, 0, 1), new Date(2025, 0, 10)]} />,
			'1/1/2025',
		],
	])('%s', ([, ui, text]) => {
		const { container } = renderUI(ui())

		expect(container.textContent).toContain(text)
	})

	it('reads the ambient locale for the trigger label, as the calendar does', () => {
		const date = new Date(2025, 0, 15)

		const { container } = renderUI(
			<LocaleProvider locale="de-DE">
				<DatePicker value={date} />
			</LocaleProvider>,
		)

		// de-DE writes day-first with dot separators; the trigger followed the
		// runtime default rather than the provider before.
		expect(container.textContent).toContain('15.1.2025')

		expect(container.textContent).not.toContain('1/15/2025')
	})

	it('writes the trigger label in a pinned format over the ambient locale', () => {
		const { container } = renderUI(
			<LocaleProvider locale="de-DE">
				<DatePicker format="YYYY-MM-DD" value={new Date(2025, 0, 15)} />
			</LocaleProvider>,
		)

		expect(getSlot(container, 'datepicker-button')).toHaveTextContent('2025-01-15')
	})

	it('pins the Gregorian calendar in the trigger label, as the grid does', () => {
		const date = new Date(2025, 0, 15)

		const { container } = renderUI(
			<LocaleProvider locale="th-TH">
				<DatePicker value={date} />
			</LocaleProvider>,
		)

		// th-TH defaults to the Buddhist calendar, where 2025 is 2568. The grid
		// names Gregorian months and years, so the trigger must agree with it.
		expect(getSlot(container, 'datepicker-button')).toHaveTextContent('2025')

		expect(getSlot(container, 'datepicker-button')).not.toHaveTextContent('2568')
	})

	it('exposes the selected date when an aria-label names the trigger', async () => {
		const { container } = renderUI(
			<DatePicker aria-label="Due date" defaultValue={new Date(2025, 0, 15)} />,
		)

		// A select-only combobox takes its value from its content, so a screen
		// reader announces the date after the name. On a button, the label hides it.
		const trigger = screen.getByRole('combobox', { name: 'Due date' })

		expect(trigger).toHaveTextContent('1/15/2025')

		expect(await axe(container)).toHaveNoViolations()
	})

	it('passes axe with read-only and required state', async () => {
		const { container } = renderUI(
			<Control required>
				<DatePicker aria-label="Due date" readOnly defaultValue={new Date(2025, 0, 15)} />
			</Control>,
		)

		expect(await axe(container)).toHaveNoViolations()
	})

	it.for<[string, DatePickerProps]>([
		['opens the calendar content on a trigger click, and closes it on the next', {}],
		['opens the range calendar on a trigger click, and closes it on the next', { range: true }],
	])('%s', async ([, variant]) => {
		const { user, container, button } = await openPicker(variant)

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

		expect(button).toBeExpanded()

		await user.click(button)

		expect(button).toBeCollapsed()
	})

	it('selects a date and calls onValueChange', async () => {
		const onChange = vi.fn()

		const defaultValue = new Date(2025, 5, 15)

		const { user } = await openPicker({ defaultValue, onValueChange: onChange })

		const day = findDay(20)

		await user.click(day)

		expect(onChange).toHaveBeenCalled()

		const arg = onChange.mock.calls[0]?.[0] as Date

		expect(arg.getMonth()).toBe(5)

		expect(arg.getDate()).toBe(20)
	})

	it('clears the selected date when the clear footer button is pressed', async () => {
		const onChange = vi.fn()

		const defaultValue = new Date(2025, 5, 15)

		const { user } = await openPicker({ defaultValue, onValueChange: onChange })

		await user.click(footerClear())

		expect(onChange).toHaveBeenCalledWith(null)
	})

	it('clears a controlled value with a single click', async () => {
		const user = setupUser()

		const { container } = renderUI(<ControlledDatePicker />)

		const button = getSlot<HTMLButtonElement>(container, 'datepicker-button')

		await user.click(button)

		const day = findDay(20)

		await user.click(day)

		expect(button).not.toHaveTextContent('Select a date')

		await user.click(button)

		await user.click(footerClear())

		expect(button).toHaveTextContent('Select a date')
	})

	it('selects today via the footer Today button', async ({ clock }) => {
		clock.set(new Date(2025, 5, 20, 9))

		const onChange = vi.fn()

		const { user } = await openPicker({ onValueChange: onChange })

		await user.click(screen.getByRole('button', { name: 'Today' }))

		expect(onChange).toHaveBeenCalledExactlyOnceWith(new Date(2025, 5, 20))
	})

	it('refocuses the trigger when closed with Escape', async () => {
		const { user, container, button } = await openPicker()

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

		await user.keyboard('{Escape}')

		expect(button).toBeCollapsed()

		expect(button).toHaveFocus()
	})

	it('refocuses the trigger after selecting a date', async () => {
		const defaultValue = new Date(2025, 5, 15)

		const { user, button } = await openPicker({ defaultValue })

		const day = findDay(20)

		await user.click(day)

		expect(button).toBeCollapsed()

		expect(button).toHaveFocus()
	})

	it('refocuses the trigger when closed via Escape (reason-driven)', () => {
		const apiRef: { current: DatePickerApi | null } = { current: null }

		const { container } = renderUI(<CloseReasonHarness apiRef={apiRef} />)

		const trigger = getSlot<HTMLButtonElement>(container, 'harness-trigger')

		act(() => apiRef.current?.onOpenChange(true))

		act(() => apiRef.current?.onOpenChange(false, undefined, 'escape-key'))

		expect(trigger).toHaveFocus()
	})

	it('does not refocus the trigger when dismissed by an outside press', () => {
		const apiRef: { current: DatePickerApi | null } = { current: null }

		const { container } = renderUI(<CloseReasonHarness apiRef={apiRef} />)

		const trigger = getSlot<HTMLButtonElement>(container, 'harness-trigger')

		act(() => apiRef.current?.onOpenChange(true))

		act(() => apiRef.current?.onOpenChange(false, undefined, 'outside-press'))

		expect(trigger).not.toHaveFocus()
	})

	it('leaves focus put when it is already inside the reference at close', () => {
		const apiRef: { current: DatePickerApi | null } = { current: null }

		const { container } = renderUI(<CloseReasonHarness apiRef={apiRef} />)

		const input = getSlot<HTMLInputElement>(container, 'harness-input')

		act(() => apiRef.current?.onOpenChange(true))

		input.focus()

		act(() => apiRef.current?.onOpenChange(false, undefined, 'escape-key'))

		expect(input).toHaveFocus()
	})
})

describe('DatePicker clearable', () => {
	it('shows a trigger clear button only when clearable and a value is set', () => {
		const { rerender } = renderUI(<DatePicker clearable value={new Date(2025, 0, 15)} />)

		expect(screen.getByRole('button', { name: 'Clear selection' })).toBeInTheDocument()

		// No value → no clear affordance; the calendar icon keeps the slot.
		rerender(<DatePicker clearable value={undefined} />)

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
	})

	it('gives the clear suffix the select affix, as Listbox and Combobox do', () => {
		renderUI(<DatePicker clearable value={new Date(2025, 0, 15)} />)

		const suffix = screen
			.getByRole('button', { name: 'Clear selection' })
			.closest('[data-slot="suffix"]')

		// The whole column of the affix is a press target, as in the select family.
		expect(suffix).toHaveClass('self-stretch', 'peer/suffix')
	})

	it('clears the value from the trigger and returns focus to the trigger', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(
			<DatePicker clearable defaultValue={new Date(2025, 0, 15)} onValueChange={onChange} />,
		)

		await user.click(screen.getByRole('button', { name: 'Clear selection' }))

		expect(onChange).toHaveBeenCalledWith(null)

		// The clear button unmounts once empty; focus returns to the trigger
		// instead of falling to <body> (WCAG 2.4.3), and the calendar stays closed.
		expect(bySlot(container, 'datepicker-button')).toHaveFocus()

		expect(bySlot(container, 'datepicker-content')).not.toBeInTheDocument()
	})

	it('names the trigger clear button with the label option', () => {
		renderUI(<DatePicker clearable={{ label: 'Clear start' }} value={new Date(2025, 0, 15)} />)

		expect(screen.getByRole('button', { name: 'Clear start' })).toBeInTheDocument()
	})

	it('names the clear button of the typed input with the label option', () => {
		renderUI(
			<DatePicker input clearable={{ label: 'Clear start' }} value={new Date(2025, 0, 15)} />,
		)

		expect(screen.getByRole('button', { name: 'Clear start' })).toBeInTheDocument()
	})

	it('omits the trigger clear button with clearable={false}', () => {
		renderUI(<DatePicker clearable={false} value={new Date(2025, 0, 15)} />)

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
	})

	it('omits the trigger clear button when disabled', () => {
		renderUI(<DatePicker clearable disabled value={new Date(2025, 0, 15)} />)

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
	})

	// Listbox, Combobox, and DateInput hide the clear under readOnly, so every
	// DatePicker variant hides it too.
	it('omits the trigger clear button when readOnly', () => {
		const { rerender } = renderUI(<DatePicker clearable readOnly value={new Date(2025, 0, 15)} />)

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()

		rerender(
			<DatePicker range clearable readOnly value={[new Date(2025, 5, 1), new Date(2025, 5, 3)]} />,
		)

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()

		rerender(
			<DatePicker
				relative
				clearable
				readOnly
				value={[{ from: new Date(2025, 5, 1), to: new Date(2025, 5, 3) }]}
			/>,
		)

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
	})

	it('clears a range from the trigger clear button', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		renderUI(
			<DatePicker
				range
				clearable
				defaultValue={[new Date(2025, 5, 1), new Date(2025, 5, 3)]}
				onValueChange={onChange}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'Clear selection' }))

		expect(onChange).toHaveBeenCalledWith(null)
	})
})

describe('DatePicker open state', () => {
	it('opens uncontrolled from defaultOpen', () => {
		renderUI(<DatePicker defaultOpen aria-label="Due date" />)

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	it('reports open transitions through onOpenChange', async () => {
		const onOpenChange = vi.fn()

		await openPicker({ onOpenChange, 'aria-label': 'Due date' })

		expect(onOpenChange).toHaveBeenCalledWith(true)
	})

	it('stays closed while controlled open=false', async () => {
		await openPicker({ open: false, onOpenChange: () => {}, 'aria-label': 'Due date' })

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('closes on a press of the day that is already selected', async () => {
		const { user, button } = await openPicker({
			defaultValue: new Date(2025, 5, 12),
			'aria-label': 'Due date',
		})

		await user.click(screen.getByRole('option', { name: /\b12\b/ }))

		expect(button).toBeCollapsed()
	})

	it('readOnly blocks opening but keeps the trigger focusable', async () => {
		const { button: trigger } = await openPicker({ readOnly: true, 'aria-label': 'Due date' })

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		// Unlike `disabled`, the trigger still takes focus so the value stays
		// reachable and submittable.
		trigger.focus()

		expect(document.activeElement).toBe(trigger)
	})

	// ListboxButton marks a read-only trigger, so the DatePicker trigger does too.
	it.each([
		['single', <DatePicker key="single" readOnly aria-label="Due date" />],
		['range', <DatePicker key="range" range readOnly aria-label="Stay" />],
		['relative', <DatePicker key="relative" relative readOnly aria-label="Window" />],
	])('marks the %s trigger read-only', (_, node) => {
		const { container } = renderUI(node)

		const trigger = getSlot(container, 'datepicker-button')

		expect(trigger).toHaveAttribute('aria-readonly', 'true')

		expect(trigger).toHaveAttribute('data-readonly')
	})

	it('marks a read-only Control trigger read-only', () => {
		const { container } = renderUI(
			<Control readOnly>
				<DatePicker aria-label="Due date" />
			</Control>,
		)

		expect(getSlot(container, 'datepicker-button')).toHaveAttribute('aria-readonly', 'true')
	})

	it('leaves an editable trigger unmarked', () => {
		const { container } = renderUI(<DatePicker aria-label="Due date" />)

		const trigger = getSlot(container, 'datepicker-button')

		expect(trigger).not.toHaveAttribute('aria-readonly')

		expect(trigger).not.toHaveAttribute('data-readonly')
	})
})

describe('DatePicker footer', () => {
	it('drops the Today button but keeps Clear with footer={{ today: false }}', async () => {
		await openPicker({ defaultValue: new Date(2025, 5, 15), footer: { today: false } })

		expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()

		expect(footerClear()).toBeInTheDocument()
	})

	it('drops the footer Clear but keeps Today with footer={{ clear: false }}', async () => {
		await openPicker({ defaultValue: new Date(2025, 5, 15), footer: { clear: false } })

		const toolbar = screen.getByRole('toolbar', { name: 'Date picker actions' })

		expect(within(toolbar).getByRole('button', { name: 'Today' })).toBeInTheDocument()

		// Only the footer Clear is gated; the trigger keeps its own clear affordance.
		expect(
			within(toolbar).queryByRole('button', { name: 'Clear selection' }),
		).not.toBeInTheDocument()
	})

	it('renders no footer toolbar when both buttons are disabled', async () => {
		await openPicker({
			defaultValue: new Date(2025, 5, 15),
			footer: { today: false, clear: false },
		})

		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()
	})

	it('renders no footer toolbar with footer={false}', async () => {
		await openPicker({ defaultValue: new Date(2025, 5, 15), footer: false })

		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()
	})

	it('drops the range footer Clear with footer={{ clear: false }}', async () => {
		const defaultValue: [Date, Date] = [new Date(2025, 5, 1), new Date(2025, 5, 3)]

		await openPicker({ range: true, defaultValue, footer: { clear: false } })

		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()
	})

	// A controlled `open` still shows the calendar under readOnly. The footer
	// buttons do nothing there, so every variant hides the footer.
	it.each([
		['single', <DatePicker key="single" readOnly open value={new Date(2025, 5, 15)} />],
		[
			'range',
			<DatePicker
				key="range"
				range
				footer
				readOnly
				open
				value={[new Date(2025, 5, 1), new Date(2025, 5, 3)]}
			/>,
		],
		[
			'relative',
			<DatePicker
				key="relative"
				relative
				readOnly
				open
				value={[{ from: new Date(2025, 5, 1), to: new Date(2025, 5, 3) }]}
			/>,
		],
	])('hides the %s footer when readOnly', (_, node) => {
		renderUI(node)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()
	})
})

// The calendar variants follow the APG date picker dialog: DOM focus moves
// through the days, and the calendar owns the keys.
describe('DatePicker keyboard', () => {
	it.each(['{ArrowDown}', '{ArrowUp}', '{Enter}', ' '])(
		'opens the calendar from the closed trigger with %s',
		async (key) => {
			const user = setupUser()

			const { container } = renderUI(<DatePicker />)

			const button = getSlot<HTMLButtonElement>(container, 'datepicker-button')

			button.focus()

			await user.keyboard(key)

			expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

			expect(button).toBeExpanded()
		},
	)

	// Opens a picker with `props` from the keyboard, as a keyboard user does.
	async function openWithKeys(props: DatePickerProps) {
		const user = setupUser()

		const view = renderUI(<DatePicker {...props} />)

		const button = getSlot<HTMLButtonElement>(view.container, 'datepicker-button')

		button.focus()

		await user.keyboard('{Enter}')

		return { ...view, user, button }
	}

	it.for(pickers)('focuses the selected day when the %s dialog opens', async ([, variant]) => {
		const props: DatePickerProps = variant.range
			? { range: true, defaultValue: [new Date(2025, 5, 15), new Date(2025, 5, 18)] }
			: { defaultValue: new Date(2025, 5, 15) }

		await openWithKeys(props)

		expect(findDay(15)).toHaveFocus()

		expect(findDay(15)).toHaveAttribute('aria-selected', 'true')
	})

	it('focuses today when the dialog opens with no value', async ({ clock }) => {
		clock.set(new Date(2025, 5, 20, 9))

		const { button } = await openWithKeys({})

		await clock.advance(16)

		expect(findDay(20)).toHaveFocus()

		expect(button).toBeExpanded()
	})

	it('focuses the first enabled day when today is outside min and max', async ({ clock }) => {
		clock.set(new Date(2025, 5, 20, 9))

		await openWithKeys({ min: new Date(2025, 5, 24), max: new Date(2025, 6, 31) })

		await clock.advance(16)

		expect(findDay(24)).toHaveFocus()
	})

	it('moves DOM focus with the arrow keys, the Page keys, Home, and End', async () => {
		const { user } = await openWithKeys({ defaultValue: new Date(2025, 5, 15) })

		await user.keyboard('{ArrowRight}')

		expect(findDay(16)).toHaveFocus()

		await user.keyboard('{ArrowDown}')

		expect(findDay(23)).toHaveFocus()

		await user.keyboard('{PageDown}')

		expect(screen.getByRole('button', { name: /July 2025/ })).toBeInTheDocument()

		expect(findDay(23)).toHaveFocus()

		await user.keyboard('{Shift>}{PageUp}{/Shift}')

		expect(screen.getByRole('button', { name: /July 2024/ })).toBeInTheDocument()

		expect(findDay(23)).toHaveFocus()

		await user.keyboard('{Home}')

		expect(findDay(1)).toHaveFocus()

		await user.keyboard('{End}')

		expect(findDay(31)).toHaveFocus()
	})

	it('keeps focus on a day when an arrow move crosses months', async () => {
		const { user } = await openWithKeys({ defaultValue: new Date(2025, 6, 3) })

		expect(findDay(3)).toHaveFocus()

		// The move re-anchors the view to June and unmounts every July day button.
		await user.keyboard('{ArrowUp}')

		expect(screen.getByRole('button', { name: /June 2025/ })).toBeInTheDocument()

		expect(findDay(26)).toHaveFocus()
	})

	it('draws the focus ring on the focused day from the keyboard', async () => {
		await openWithKeys({ defaultValue: new Date(2025, 5, 15) })

		// A real focus shows the `focus-visible` ring of the day button.
		expect(findDay(15).className).toContain('focus-visible:outline-2')

		expect(findDay(15)).not.toHaveClass('outline-2')
	})

	it('keeps arrow keys inside the open month picker', async ({ clock }) => {
		const { container } = renderUI(<DatePicker defaultValue={new Date(2025, 5, 15)} />)

		const button = getSlot<HTMLButtonElement>(container, 'datepicker-button')

		button.focus()

		await clock.user.keyboard('{ArrowDown}') // open

		await clock.user.click(screen.getByRole('button', { name: /June 2025/ }))

		const jun = screen.getByRole('option', { name: 'Jun', selected: true })

		// The picker focuses its selected cell one frame after open.
		await clock.advance(16)

		expect(jun).toHaveFocus()

		await clock.user.keyboard('{ArrowUp}') // second row → first row (Mar)

		await clock.user.keyboard('{ArrowUp}') // first row → year label in the picker header

		const yearLabel = screen.getByRole('button', { name: '2025' })

		expect(yearLabel).toHaveFocus()

		// No move applies; the press must stay sealed in the picker rather than
		// drive the calendar underneath.
		await clock.user.keyboard('{ArrowUp}')

		expect(yearLabel).toHaveFocus()

		expect(screen.getByRole('listbox', { name: 'Select month, 2025' })).toBeInTheDocument()
	})

	it.each(['{Enter}', ' '])('commits the focused day with %s', async (key) => {
		const onChange = vi.fn()

		const { user, button } = await openWithKeys({
			defaultValue: new Date(2025, 5, 15),
			onValueChange: onChange,
		})

		await user.keyboard('{ArrowDown}') // one week forward → the 22nd

		await user.keyboard(key)

		expect(onChange).toHaveBeenCalledExactlyOnceWith(new Date(2025, 5, 22))

		expect(button).toBeCollapsed()

		expect(button).toHaveFocus()
	})

	it('closes on Escape from a day and returns focus to the trigger', async () => {
		const { user, button } = await openWithKeys({ defaultValue: new Date(2025, 5, 15) })

		await user.keyboard('{ArrowRight}{Escape}')

		expect(button).toBeCollapsed()

		expect(button).toHaveFocus()
	})

	it('enters the shown month on ArrowDown from the header after Next month', async () => {
		const { user } = await openWithKeys({ defaultValue: new Date(2025, 5, 15) })

		const next = screen.getByRole('button', { name: 'Next month' })

		// A press focuses the button, so the focus does not stay on a June day
		// that the step unmounts.
		await user.click(next)

		expect(next).toHaveFocus()

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('button', { name: /July 2025/ })).toBeInTheDocument()

		expect(findDay(1)).toHaveFocus()
	})

	it('moves the focus from the footer up into the grid', async () => {
		const { user } = await openWithKeys({ defaultValue: new Date(2025, 5, 15) })

		act(() => footerClear().focus())

		await user.keyboard('{ArrowUp}')

		expect(findDay(15)).toHaveFocus()
	})

	it('selects each day of a range and announces the start after the first press', async () => {
		const onChange = vi.fn()

		const { user } = await openWithKeys({
			range: true,
			defaultValue: [new Date(2025, 5, 10), new Date(2025, 5, 12)],
			onValueChange: onChange,
		})

		expect(findDay(11)).toHaveAttribute('aria-selected', 'true')

		expect(findDay(10)).toHaveFocus()

		await user.keyboard('{Enter}') // a new start on the 10th

		await expectAnnouncement('Start date Tuesday, June 10, 2025. Select the end date.')

		// The focus previews the end. The preview selects no day.
		await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')

		expect(findDay(13)).toHaveFocus()

		expect(findDay(12)).toHaveAttribute('aria-selected', 'false')

		await user.keyboard('{Enter}')

		expect(onChange).toHaveBeenCalledExactlyOnceWith([new Date(2025, 5, 10), new Date(2025, 5, 13)])
	})
})

describe('DatePicker range', () => {
	it('commits a one-day range on two presses of the same day', async () => {
		stubMatchMedia(isNarrow)

		const onValueChange = vi.fn()

		const defaultValue: [Date, Date] = [new Date(2025, 5, 1), new Date(2025, 5, 2)]

		const { user } = await openPicker({ range: true, defaultValue, onValueChange })

		await user.click(screen.getByRole('option', { name: /\b12\b/ }))

		await user.click(screen.getByRole('option', { name: /\b12\b/ }))

		const range = onValueChange.mock.lastCall?.[0] as [Date, Date] | undefined

		expect(range?.map((day) => day.getDate())).toEqual([12, 12])
	})

	it('shows no footer by default, and Clear with footer', async () => {
		const defaultValue: [Date, Date] = [new Date(2025, 5, 1), new Date(2025, 5, 3)]

		const { rerender } = renderUI(<DatePicker range open defaultValue={defaultValue} />)

		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()

		rerender(<DatePicker range open defaultValue={defaultValue} footer />)

		expect(footerClear()).toBeInTheDocument()
	})

	it('clears the range from the trigger by default', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<DatePicker
				range
				defaultValue={[new Date(2025, 5, 1), new Date(2025, 5, 3)]}
				onValueChange={onValueChange}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'Clear selection' }))

		expect(onValueChange).toHaveBeenLastCalledWith(null)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
	})
})

describe('DatePicker input', () => {
	it('renders no DateInput without the input prop', () => {
		const { container } = renderUI(<DatePicker />)

		expect(bySlot(container, 'datepicker-input')).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Open calendar' })).not.toBeInTheDocument()
	})

	it('renders a DateInput with a calendar suffix button instead of the trigger', () => {
		const { container } = renderUI(<DatePicker input />)

		expect(bySlot(container, 'datepicker-input')).toBeInTheDocument()

		expect(bySlot(container, 'datepicker-button')).not.toBeInTheDocument()

		const calendar = screen.getByRole('button', { name: 'Open calendar' })

		expect(container.querySelector('[data-slot=suffix]')).toContainElement(calendar)

		expect(calendar).toBeCollapsed()
	})

	it('renders its prefix before the typed date', () => {
		const { container } = renderUI(<DatePicker input prefix={<span>Expired</span>} />)

		const prefix = getSlot(container, 'prefix')

		expect(prefix).toHaveTextContent('Expired')

		expect(prefix.compareDocumentPosition(getSlot(container, 'datepicker-input'))).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		)
	})

	it('renders the value through the format', () => {
		const { container } = renderUI(<DatePicker input defaultValue={new Date(2026, 5, 15)} />)

		expect(getSlot<HTMLInputElement>(container, 'datepicker-input').value).toBe('06/15/2026')
	})

	it('emits a typed date through onValueChange', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(<DatePicker input onValueChange={onChange} />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '12252026')

		expect(input.value).toBe('12/25/2026')

		const emitted = onChange.mock.lastCall?.[0] as Date

		expect(emitted.getMonth()).toBe(11)

		expect(emitted.getDate()).toBe(25)
	})

	it('opens the calendar from the suffix calendar button', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker input />)

		const calendar = screen.getByRole('button', { name: 'Open calendar' })

		await user.click(calendar)

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

		expect(calendar).toBeExpanded()
	})

	// B01-C03: a blur from the calendar button would refuse a partial entry.
	it('prevents the mousedown default on the calendar button', () => {
		renderUI(<DatePickerCalendarButton open={false} onActivate={() => {}} />)

		// fireEvent returns false when a handler calls preventDefault.
		expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Open calendar' }))).toBe(false)
	})

	it('keeps focus on a partial entry when the calendar button opens the calendar', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker input />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '12/3')

		await user.click(screen.getByRole('button', { name: 'Open calendar' }))

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

		expect(input).toHaveFocus()

		expect(input.value).toBe('12/3')

		expect(input).not.toHaveAttribute('aria-invalid')
	})

	it('writes a picked date back into the input', async () => {
		const { user, input } = await openInputPicker()

		await user.click(findDay(20))

		expect(input.value).toBe('06/20/2025')
	})

	it('makes the typed input read-only and drops its clear when readOnly', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(
			<DatePicker
				input
				readOnly
				clearable
				defaultValue={new Date(2026, 5, 15)}
				onValueChange={onChange}
			/>,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		expect(input).toHaveAttribute('readonly')

		expect(screen.queryByRole('button', { name: 'Clear date' })).not.toBeInTheDocument()

		await user.type(input, '1')

		expect(input.value).toBe('06/15/2026')

		expect(onChange).not.toHaveBeenCalled()
	})

	// B02-C07: readOnly blocks the open, so the calendar button must not offer it.
	it('disables the calendar button when readOnly', () => {
		const { rerender } = renderUI(
			<Control readOnly>
				<DatePicker input aria-label="Due date" />
			</Control>,
		)

		expect(screen.getByRole('button', { name: 'Open calendar' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)

		// A controlled `open` still shows the calendar, so the button can close it.
		rerender(<DatePicker input readOnly open aria-label="Due date" />)

		expect(screen.getByRole('button', { name: 'Close calendar' })).not.toHaveAttribute(
			'aria-disabled',
		)
	})

	// The Calendar and the trigger label follow the ambient locale, so the typed
	// field must follow it too. It was pinned to month-first before.
	it('masks and parses the typed date in the ambient locale layout', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(
			<LocaleProvider locale="en-GB">
				<DatePicker input onValueChange={onChange} />
			</LocaleProvider>,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		expect(input).toHaveAttribute('placeholder', 'DD/MM/YYYY')

		await user.type(input, '10062026')

		expect(input.value).toBe('10/06/2026')

		const emitted = onChange.mock.lastCall?.[0] as Date

		expect(emitted.getMonth()).toBe(5)

		expect(emitted.getDate()).toBe(10)
	})

	it('keeps a pinned format over the ambient locale', () => {
		const { container } = renderUI(
			<LocaleProvider locale="en-GB">
				<DatePicker input format="YYYY-MM-DD" defaultValue={new Date(2026, 5, 10)} />
			</LocaleProvider>,
		)

		expect(getSlot<HTMLInputElement>(container, 'datepicker-input').value).toBe('2026-06-10')
	})

	it('marks the typed input invalid from a bound field error', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ when: undefined as Date | undefined }}
				validate={{ when: (value) => (value ? undefined : 'required') }}
			>
				<DatePicker input name="when" aria-label="When" />
			</Form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		expect(input).not.toHaveAttribute('aria-invalid', 'true')

		await act(async () => {
			fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
		})

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	// K2-C02: the inner DateInput has no `name`, so the picker marks the field
	// touched when the focus leaves the input and its calendar button.
	it('marks the bound field touched when the focus leaves the reference group', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Form
				validateOn="touched"
				defaultValues={{ when: undefined as Date | undefined }}
				validate={{ when: (value) => (value ? undefined : 'required') }}
			>
				<DatePicker input name="when" aria-label="When" />
				<button type="button">Next</button>
			</Form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		act(() => input.focus())

		// The calendar button is in the reference group, so the field stays untouched.
		await user.tab()

		expect(screen.getByRole('button', { name: /calendar/i })).toHaveFocus()

		expect(input).not.toHaveAttribute('aria-invalid', 'true')

		await user.tab()

		expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus()

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it.each([
		['single', <DatePicker key="a" name="when" aria-label="When" />],
		['range', <DatePicker key="b" range name="when" aria-label="When" />],
		['relative', <DatePicker key="c" relative name="when" aria-label="When" />],
	])(
		'marks the bound field touched when the focus leaves the closed %s trigger',
		async (_, picker) => {
			const user = setupUser()

			const { container } = renderUI(
				<Form
					validateOn="touched"
					defaultValues={{ when: undefined as unknown }}
					validate={{ when: (value) => (value ? undefined : 'required') }}
				>
					{picker}
					<button type="button">Next</button>
				</Form>,
			)

			const button = getSlot(container, 'datepicker-button')

			await user.tab()

			expect(button).toHaveFocus()

			expect(button).not.toHaveAttribute('aria-invalid', 'true')

			await user.tab()

			expect(button).toHaveAttribute('aria-invalid', 'true')
		},
	)

	it('keeps the bound field untouched while the focus goes into the open calendar', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Form defaultValues={{ when: undefined as Date | undefined }}>
				<DatePicker name="when" aria-label="When" />
				<FieldProbe name="when" />
			</Form>,
		)

		const button = getSlot(container, 'datepicker-button')

		await user.tab()

		await user.keyboard('{ArrowDown}')

		act(() => button.blur())

		expect(getFieldProbe('when')).toHaveAttribute('data-touched', 'false')
	})

	// `user.pointer` moves the focus as a browser does, so a press that no handler
	// cancels blurs the button before the click.
	it('keeps the bound field untouched while a press on its prefix opens the calendar', async () => {
		const user = setupUser()

		renderUI(
			<Form defaultValues={{ when: undefined as Date | undefined }}>
				<DatePicker name="when" aria-label="When" prefix="Due" />
				<FieldProbe name="when" />
			</Form>,
		)

		await user.tab()

		await user.click(screen.getByText('Due'))

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		expect(getFieldProbe('when')).toHaveAttribute('data-touched', 'false')
	})

	// Safari takes the focus from a button on a press of that button. The
	// canceled press stops it, and a first press still gives the focus.
	it('cancels a press on its trigger only while the trigger has the focus', () => {
		const { container } = renderUI(<DatePicker aria-label="When" />)

		const button = getSlot(container, 'datepicker-button')

		expect(fireEvent.mouseDown(button)).toBe(true)

		act(() => button.focus())

		expect(fireEvent.mouseDown(button)).toBe(false)
	})

	it('keeps the bound field untouched while the focus moves to its clear button', async () => {
		const user = setupUser()

		renderUI(
			<Form defaultValues={{ when: new Date(2026, 0, 15) }}>
				<DatePicker name="when" aria-label="When" clearable />
				<FieldProbe name="when" />
				<button type="button">Next</button>
			</Form>,
		)

		await user.tab()

		await user.tab()

		expect(screen.getByRole('button', { name: /clear/i })).toHaveFocus()

		expect(getFieldProbe('when')).toHaveAttribute('data-touched', 'false')

		await user.tab()

		expect(getFieldProbe('when')).toHaveAttribute('data-touched', 'true')
	})

	// B01-C02: the inner DateInput has no `name`, so the picker passes the reset
	// count of its Form down.
	it('drops a refused partial entry when the bound Form resets to the same empty value', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Form defaultValues={{ when: undefined as Date | undefined }}>
				<DatePicker input name="when" aria-label="When" />
				<button type="reset">Reset</button>
			</Form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '01/0')

		await user.tab()

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(screen.getByText(/Enter a valid date/)).toBeInTheDocument()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		expect(input).toHaveValue('')

		expect(input).not.toHaveAttribute('aria-invalid')

		expect(screen.queryByText(/Enter a valid date/)).not.toBeInTheDocument()
	})

	// A `value` prop gives the value to the parent, so the picker passes no Form
	// reset down, also when it has a `name`.
	it('keeps the typed text of a controlled picker with a name when the Form resets', async () => {
		const user = setupUser()

		function Controlled() {
			const [when, setWhen] = useState<Date | null>(null)

			return (
				<Form defaultValues={{ when: undefined as Date | undefined }}>
					<DatePicker input name="when" aria-label="When" value={when} onValueChange={setWhen} />
					<button type="reset">Reset</button>
				</Form>
			)
		}

		const { container } = renderUI(<Controlled />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '01/0')

		await user.tab()

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		expect(input).toHaveValue('01/0')
	})

	it('marks the typed input invalid from an enclosing Control error', () => {
		const { container } = renderUI(
			<Control severity="error">
				<DatePicker input aria-label="When" />
			</Control>,
		)

		expect(getSlot<HTMLInputElement>(container, 'datepicker-input')).toHaveAttribute(
			'aria-invalid',
			'true',
		)
	})

	it('disables the input and the calendar button when disabled', () => {
		const { container } = renderUI(<DatePicker input disabled />)

		expect(bySlot(container, 'datepicker-input')).toBeDisabled()

		expect(screen.getByRole('button', { name: 'Open calendar' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)
	})

	it('passes min and max through to the typed date', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(
			<DatePicker input max={new Date(2026, 11, 31)} onValueChange={onChange} />,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '06152027')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(onChange).not.toHaveBeenCalledWith(expect.any(Date))
	})

	it("surfaces DateInput's bound message for an out-of-range typed entry", async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker input max={new Date(2026, 11, 31)} />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '06152027')

		const message = bySlot(container, 'message')

		expect(message).toHaveTextContent('Enter a date on or before 12/31/2026.')

		// The message sits in the control wrapper directly after the input frame,
		// so the field adjacency carried on the wrapper spaces it like a <Field>.
		expect(message?.parentElement).toBe(bySlot(container, 'control'))

		expect(message?.previousElementSibling).toHaveAttribute('data-slot', 'control-frame')
	})

	// Tab-cycle seam (`useDatePickerInputTab`): the handlers redirect focus at
	// the edges of the reference group and the dialog. The full loop under real
	// sequential focus navigation runs in the browser suite
	// (browser/floating-ui/date-picker-input-tab.test.tsx).
	it('hands Tab from the calendar button to the dialog, and back from its far edge', async () => {
		const { input } = await openInputPicker()

		const calendar = screen.getByRole('button', { name: 'Close calendar' })

		// Forward off the reference group's last tabbable: dialog's first.
		fireEvent.keyDown(calendar, { key: 'Tab' })

		expect(screen.getByRole('button', { name: 'Previous month' })).toHaveFocus()

		// Forward off the dialog's last tabbable: back to the input.
		fireEvent.keyDown(footerClear(), { key: 'Tab' })

		expect(input).toHaveFocus()
	})

	it('hands Shift+Tab from the input to the dialog, and back from its near edge', async () => {
		const { input } = await openInputPicker()

		const calendar = screen.getByRole('button', { name: 'Close calendar' })

		// Backward off the reference group's first tabbable: dialog's last.
		fireEvent.keyDown(input, { key: 'Tab', shiftKey: true })

		expect(footerClear()).toHaveFocus()

		// Backward off the dialog's first tabbable: the calendar button.
		fireEvent.keyDown(screen.getByRole('button', { name: 'Previous month' }), {
			key: 'Tab',
			shiftKey: true,
		})

		expect(calendar).toHaveFocus()
	})

	it('leaves Tab alone while the calendar is closed', () => {
		const { container } = renderUI(<DatePicker input />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		input.focus()

		fireEvent.keyDown(input, { key: 'Tab', shiftKey: true })

		expect(input).toHaveFocus()
	})

	// C01: the return target is the input, not the first button in the wrapper.
	it('returns focus to the input when Escape closes from a footer button', async () => {
		const { user, container, input } = await openInputPicker()

		input.focus()

		await user.keyboard('{Shift>}{Tab}{/Shift}')

		expect(footerClear()).toHaveFocus()

		await user.keyboard('{Escape}')

		expect(bySlot(container, 'datepicker-content')).not.toBeInTheDocument()

		expect(input).toHaveFocus()
	})

	// B01-C09, Q2: a Tab-focused header button acts as the header zone of the model.
	it('enters the shown month on ArrowDown from a focused header button and returns focus to the input', async () => {
		const { user, input } = await openInputPicker()

		await user.click(screen.getByRole('button', { name: 'Next month' })) // show July

		const next = screen.getByRole('button', { name: 'Next month' })

		act(() => next.focus())

		await user.keyboard('{ArrowDown}')

		expect(input).toHaveFocus()

		expect(screen.getByRole('button', { name: /July 2025/ })).toBeInTheDocument()

		expect(input).toHaveActiveDescendant(findDay(1))
	})

	// B01-C12, Q8: a Tab-focused day acts as the grid zone of the model at its date.
	it('steps from a focused day on ArrowRight and returns focus to the input', async () => {
		const { user, input } = await openInputPicker()

		const day = findDay(20)

		act(() => day.focus())

		await user.keyboard('{ArrowRight}')

		expect(input).toHaveFocus()

		expect(input).toHaveActiveDescendant(findDay(21))
	})

	// B01-C12, Q11: a Page key from a focused day steps a month from that day.
	it('pages a month from a focused day and returns focus to the input', async () => {
		const { user, input } = await openInputPicker()

		await user.click(screen.getByRole('button', { name: 'Next month' })) // show July

		act(() => findDay(20).focus())

		await user.keyboard('{PageDown}')

		expect(input).toHaveFocus()

		expect(screen.getByRole('button', { name: /August 2025/ })).toBeInTheDocument()

		expect(input).toHaveActiveDescendant(findDay(20))
	})

	// B01-C12, Q8: ArrowUp on the top row steps a week back from the focused day.
	it('steps a week back from a focused day on the top row', async () => {
		const { user, input } = await openInputPicker()

		act(() => findDay(2).focus())

		await user.keyboard('{ArrowUp}')

		expect(input).toHaveFocus()

		expect(screen.getByRole('button', { name: /May 2025/ })).toBeInTheDocument()

		expect(input).toHaveActiveDescendant(findDay(26))
	})

	// B01-C09, Q10: a Tab from a focused header button does not move the highlight to that button.
	it('does not highlight a focused header button on Tab', async () => {
		const { user } = await openInputPicker()

		const next = screen.getByRole('button', { name: 'Next month' })

		act(() => next.focus())

		await user.keyboard('{Tab}')

		expect(next).not.toHaveClass('outline-2')
	})

	// B01-C09, Q2: Left and Right wrap between Clear and Today from a Tab-focused footer button.
	it('wraps the footer highlight on ArrowRight from a focused footer button', async () => {
		const { user, input } = await openInputPicker()

		input.focus()

		await user.keyboard('{Shift>}{Tab}{/Shift}')

		expect(footerClear()).toHaveFocus()

		await user.keyboard('{ArrowRight}')

		expect(input).toHaveFocus()

		expect(screen.getByRole('button', { name: 'Today' })).toHaveClass('outline-2')

		expect(footerClear()).not.toHaveClass('outline-2')
	})

	// Q7: the close from the calendar button gives focus to the input.
	it('leaves focus on the input when a click on the calendar button closes the calendar', async () => {
		const { user, container, input } = await openInputPicker()

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Close calendar' }))

		expect(bySlot(container, 'datepicker-content')).not.toBeInTheDocument()

		expect(input).toHaveFocus()
	})

	it('keeps focus and text in the input when Escape closes mid-edit', async () => {
		const { user, container, input } = await openInputPicker({})

		await user.click(input)

		await user.type(input, '12252026')

		await user.keyboard('{Escape}')

		expect(bySlot(container, 'datepicker-content')).not.toBeInTheDocument()

		expect(input).toHaveFocus()

		expect(input.value).toBe('12/25/2026')
	})

	// The reported bug: opening the calendar seized DOM focus onto the dialog
	// container, dropping it from the editable field. `input` mode now seeds
	// open-focus on the DateInput itself (so the user can keep typing and the
	// keydown stream roves the grid) never the dialog container.
	it('focuses the input when the calendar opens, not the dialog', async () => {
		const { input } = await openInputPicker({})

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		// Focus lands on the editable field, never the dialog container.
		expect(input).toHaveFocus()

		expect(screen.getByRole('dialog')).not.toHaveFocus()
	})

	it('accepts typing into the input after opening from the calendar button', async () => {
		const onChange = vi.fn()

		const { user, input } = await openInputPicker({ onValueChange: onChange })

		// Open-focus landed on the field, so digits type straight through.
		await user.keyboard('12252026')

		expect(input.value).toBe('12/25/2026')

		expect(onChange).toHaveBeenLastCalledWith(expect.any(Date))
	})

	it('opens from the input with ArrowDown while keeping focus on it', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker input />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		input.focus()

		await user.keyboard('{ArrowDown}')

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

		expect(input).toHaveFocus()
	})

	it('leaves a closed-calendar Enter to the field (commits typed text, no open)', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(<DatePicker input onValueChange={onChange} />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '12252026')

		await user.keyboard('{Enter}')

		// Enter committed the typed date and kept the focus in the field; it did not
		// open the calendar the way the button-trigger variant's Enter does.
		expect(bySlot(container, 'datepicker-content')).not.toBeInTheDocument()

		expect(onChange).toHaveBeenLastCalledWith(expect.any(Date))

		expect(input).toHaveFocus()
	})

	it('roves the grid via aria-activedescendant while focus stays on the input', async () => {
		const user = setupUser()

		// June 2025; the initial highlight lands on the 15th.
		const { container } = renderUI(<DatePicker input defaultValue={new Date(2025, 5, 15)} />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		input.focus()

		// Closed: no active-descendant wiring.
		expect(input).not.toHaveAttribute('aria-controls')

		expect(input).not.toHaveAttribute('aria-activedescendant')

		await user.keyboard('{ArrowDown}') // open

		// Open: aria-controls names the day listbox the cursor moves through.
		expect(ariaTarget(input, 'aria-controls')).toHaveRole('listbox')

		await user.keyboard('{ArrowDown}') // materialize the highlight on the 15th

		expect(input).toHaveFocus()

		// The active descendant names the roved cell, so screen readers announce
		// the highlighted day without focus ever leaving the input.
		expect(input).toHaveActiveDescendant(findDay(15))

		const active15 = input.getAttribute('aria-activedescendant')

		await user.keyboard('{ArrowDown}') // one week forward → the 22nd

		expect(input).toHaveActiveDescendant(findDay(22))

		// Each day has its own id, so each move changes the attribute, and the
		// id of a day does not move to another cell.
		const active22 = input.getAttribute('aria-activedescendant')

		expect(active22).not.toBe(active15)

		expect(findDay(15)).toHaveAttribute('id', active15)

		await user.keyboard('{Escape}') // close clears the reference

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(input).not.toHaveAttribute('aria-controls')
	})

	it('leaves ArrowLeft, ArrowRight, and Shift+Arrow with the text while no day is highlighted', async () => {
		const { user, input } = await openInputPicker()

		for (const key of [
			'{ArrowLeft}',
			'{ArrowRight}',
			'{Shift>}{ArrowUp}{/Shift}',
			'{Shift>}{ArrowDown}{/Shift}',
		]) {
			await user.keyboard(key)

			expect(input).not.toHaveAttribute('aria-activedescendant')

			expect(screen.getByRole('toolbar', { name: 'Date picker actions' })).toBeInTheDocument()
		}

		// The caret moved: ArrowLeft and ArrowRight were not cancelled.
		const event = createEvent.keyDown(input, { key: 'ArrowLeft' })

		fireEvent(input, event)

		expect(event.defaultPrevented).toBe(false)

		expect(input).toHaveFocus()

		// ArrowDown still enters the grid.
		await user.keyboard('{ArrowDown}')

		expect(input).toHaveActiveDescendant(findDay(15))

		// With a day highlighted, ArrowRight moves the highlight.
		await user.keyboard('{ArrowRight}')

		expect(input).toHaveActiveDescendant(findDay(16))
	})

	it('commits the highlighted day on Enter without leaving the input', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(
			<DatePicker input defaultValue={new Date(2025, 5, 15)} onValueChange={onChange} />,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		input.focus()

		await user.keyboard('{ArrowDown}') // open

		await user.keyboard('{ArrowDown}') // highlight the 15th

		await user.keyboard('{ArrowDown}') // one week forward → the 22nd

		await user.keyboard('{Enter}') // commit the highlight

		expect(onChange).toHaveBeenCalledExactlyOnceWith(new Date(2025, 5, 22))

		expect(bySlot(container, 'datepicker-content')).not.toBeInTheDocument()

		// The pick writes back through the field and focus never left it.
		expect(input.value).toBe('06/22/2025')

		expect(input).toHaveFocus()
	})

	it('drops the grid highlight on a text edit, so Enter commits the typed date', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(
			<DatePicker input defaultValue={new Date(2025, 5, 15)} onValueChange={onChange} />,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		input.focus()

		await user.keyboard('{ArrowDown}') // open

		await user.keyboard('{ArrowDown}') // highlight the 15th

		expect(input).toHaveAttribute('aria-activedescendant')

		// Replace the text with a date in another month.
		await user.type(input, '12252026', {
			initialSelectionStart: 0,
			initialSelectionEnd: input.value.length,
		})

		expect(input).not.toHaveAttribute('aria-activedescendant')

		await user.keyboard('{Enter}')

		const committed = onChange.mock.lastCall?.[0] as Date

		expect(committed).toEqual(new Date(2026, 11, 25))

		expect(input.value).toBe('12/25/2026')
	})

	it('drops aria-activedescendant when the highlight leaves the grid', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker input defaultValue={new Date(2025, 5, 15)} />)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		input.focus()

		await user.keyboard('{ArrowDown}') // open

		await user.keyboard('{ArrowDown}') // highlight a grid day

		expect(input).toHaveAttribute('aria-activedescendant')

		// Shift+ArrowUp jumps to the header toolbar; only grid cells carry the
		// referenced id, so the input's active-descendant clears there.
		await user.keyboard('{Shift>}{ArrowUp}{/Shift}')

		expect(input).not.toHaveAttribute('aria-activedescendant')

		// aria-controls persists while the calendar is open.
		expect(input).toHaveAttribute('aria-controls')
	})
})

// Disables Saturdays and Sundays. In June 2025, the 14th is a Saturday and
// the 21st is a Saturday.
const isWeekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6

describe('DatePicker isDayDisabled', () => {
	it('disables the days that the rule rejects, and a press selects none', async () => {
		const onValueChange = vi.fn()

		const { user, container } = await openPicker({
			defaultValue: new Date(2025, 5, 16),
			isDayDisabled: isWeekend,
			onValueChange,
		})

		const saturday = findDay(14)

		expect(saturday).toHaveAttribute('aria-disabled', 'true')

		expect(findDay(13)).not.toHaveAttribute('aria-disabled')

		await user.click(saturday)

		expect(onValueChange).not.toHaveBeenCalled()

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()
	})

	it('selects no disabled day on Enter in input mode', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		const { container } = renderUI(
			<DatePicker
				input
				defaultValue={new Date(2025, 5, 13)}
				isDayDisabled={isWeekend}
				onValueChange={onValueChange}
			/>,
		)

		getSlot<HTMLInputElement>(container, 'datepicker-input').focus()

		await user.keyboard('{ArrowDown}') // open

		await user.keyboard('{ArrowDown}') // highlight the 13th

		await user.keyboard('{ArrowRight}') // the 14th, a Saturday

		await user.keyboard('{Enter}')

		expect(onValueChange).not.toHaveBeenCalled()

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()
	})

	it('rejects a typed day that the rule disables in input mode', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		const { container } = renderUI(
			<DatePicker input isDayDisabled={isWeekend} onValueChange={onValueChange} />,
		)

		const input = getSlot<HTMLInputElement>(container, 'datepicker-input')

		await user.type(input, '06142025')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(bySlot(container, 'message')).toHaveTextContent('This date is not available.')

		expect(onValueChange).not.toHaveBeenCalledWith(expect.any(Date))
	})

	it('drops the footer Today button while today is a disabled day', async ({ clock }) => {
		clock.set(new Date(2025, 5, 14, 9))

		await openPicker({ isDayDisabled: isWeekend })

		expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
	})

	it('gives the rule the start of today for the footer Today button', async ({ clock }) => {
		clock.set(new Date(2025, 5, 14, 9))

		const booked = new Date(2025, 5, 14).getTime()

		await openPicker({ isDayDisabled: (date) => date.getTime() === booked })

		expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
	})

	it('reads a new rule on each render', async ({ clock }) => {
		clock.set(new Date(2025, 5, 14, 9))

		const { rerender } = await openPicker()

		expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument()

		rerender(<DatePicker isDayDisabled={isWeekend} />)

		expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
	})

	it('keeps a disabled day from being an end of a range', async () => {
		const onValueChange = vi.fn()

		const { user } = await openPicker({
			range: true,
			defaultValue: [new Date(2025, 5, 2), new Date(2025, 5, 3)],
			isDayDisabled: isWeekend,
			onValueChange,
		})

		expect(findDay(14)).toHaveAttribute('aria-disabled', 'true')

		await user.click(findDay(14))

		await user.click(findDay(12))

		await user.click(findDay(17))

		const range = onValueChange.mock.lastCall?.[0] as [Date, Date] | undefined

		expect(range?.map((day) => day.getDate())).toEqual([12, 17])
	})

	it('gives the rule to the Start and End fields of a relative custom range', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<DatePicker relative isDayDisabled={isWeekend} aria-label="Range" />,
		)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		const start = screen.getByRole('textbox', { name: 'Start' })

		const end = screen.getByRole('textbox', { name: 'End' })

		await user.type(start, '06142025')

		await user.type(end, '06152025')

		expect(start).toHaveAttribute('aria-invalid', 'true')

		expect(end).toHaveAttribute('aria-invalid', 'true')
	})
})

describe('DatePicker field props', () => {
	// Each mode takes the four props, as Listbox does. The `input` mode passes
	// them to the typed field in place of the trigger.
	const modes: [string, DatePickerProps, string][] = [
		['single', {}, 'datepicker-button'],
		['range', { range: true }, 'datepicker-button'],
		['relative', { relative: true }, 'datepicker-button'],
		['input', { input: true }, 'datepicker-input'],
	]

	it.for(modes)('marks the %s field required', ([, mode, slot]) => {
		const { container } = renderUI(<DatePicker {...mode} aria-label="Due date" required />)

		// The typed field takes the native `required`, and a trigger `aria-required`.
		expect(getSlot(container, slot)).toBeRequired()
	})

	it.for(modes)(
		'lets required={false} on the %s field win over a required Control',
		([, mode, slot]) => {
			const { container } = renderUI(
				<Control required>
					<DatePicker {...mode} aria-label="Due date" required={false} />
				</Control>,
			)

			expect(getSlot(container, slot)).not.toBeRequired()
		},
	)

	it.for(modes)('puts the id on the %s field', ([, mode, slot]) => {
		const { container } = renderUI(<DatePicker {...mode} aria-label="Due date" id="due" />)

		expect(getSlot(container, slot)).toHaveAttribute('id', 'due')
	})

	it.for(modes)(
		'keeps an explicit id on the %s field over the Control id, and warns',
		([, mode, slot]) => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const { container } = renderUI(
				<Control id="deadline">
					<DatePicker {...mode} aria-label="Due date" id="due" />
				</Control>,
			)

			expect(getSlot(container, slot)).toHaveAttribute('id', 'due')

			expect(warn).toHaveBeenCalledWith(expect.stringContaining('htmlFor="due"'))
		},
	)

	it.for(modes)(
		'merges aria-describedby on the %s field ahead of the Field ids',
		([, mode, slot]) => {
			const { container } = renderUI(
				<>
					<p id="hint">Pick a weekday.</p>
					<Field>
						<Label>Due date</Label>
						<Description>The day the task ends.</Description>
						<DatePicker {...mode} aria-describedby="hint" />
					</Field>
				</>,
			)

			const ids = getSlot(container, slot).getAttribute('aria-describedby')?.split(' ') ?? []

			expect(ids[0]).toBe('hint')

			expect(ids).toHaveLength(2)
		},
	)

	it.for(modes)(
		'names the %s field from the Field label, then aria-labelledby',
		([, mode, slot]) => {
			const { container } = renderUI(
				<>
					<span id="booking">Booking</span>
					<Field>
						<Label>Due date</Label>
						<DatePicker {...mode} aria-labelledby="booking" />
					</Field>
				</>,
			)

			const ids = getSlot(container, slot).getAttribute('aria-labelledby')?.split(' ') ?? []

			// The Field label joins one time.
			expect(ids).toEqual([getSlot(container, 'label').getAttribute('id'), 'booking'])

			expect(getSlot(container, slot)).toHaveAccessibleName('Due date Booking')
		},
	)

	it.for(modes)('names a bare %s field from aria-labelledby over aria-label', ([, mode, slot]) => {
		const { container } = renderUI(
			<>
				<span id="booking">Booking</span>
				<DatePicker {...mode} aria-label="Due date" aria-labelledby="booking" />
			</>,
		)

		expect(getSlot(container, slot)).toHaveAccessibleName('Booking')
	})
})

describe('DatePicker validation', () => {
	// The frame paints the ring from a descendant `data-*` attribute, so the
	// trigger button must carry each resolved severity, as ListboxButton does.
	const variants = [
		['single', {}],
		['range', { range: true }],
		['relative', { relative: true }],
	] as const

	it.each(variants)('marks the %s trigger for a warning severity', (_, variant) => {
		const { container } = renderUI(
			<Field severity="warning">
				<DatePicker {...variant} aria-label="Due date" />
			</Field>,
		)

		const trigger = getSlot(container, 'datepicker-button')

		expect(trigger).toHaveAttribute('data-warning')

		expect(trigger).not.toHaveAttribute('aria-invalid')
	})

	it.each(variants)('marks the %s trigger for a success severity', (_, variant) => {
		const { container } = renderUI(
			<Field severity="success">
				<DatePicker {...variant} aria-label="Due date" />
			</Field>,
		)

		expect(getSlot(container, 'datepicker-button')).toHaveAttribute('data-valid')
	})

	it.each(variants)(
		'keeps the error pair on the %s trigger for an error severity',
		(_, variant) => {
			const { container } = renderUI(
				<Field severity="error">
					<DatePicker {...variant} aria-label="Due date" />
				</Field>,
			)

			const trigger = getSlot(container, 'datepicker-button')

			expect(trigger).toHaveAttribute('data-invalid')

			expect(trigger).toHaveAttribute('aria-invalid', 'true')

			expect(trigger).not.toHaveAttribute('data-warning')
		},
	)

	// The picker owns the validation state of its field. The listbox of its
	// calendar is not the control of the field, so it takes no state.
	it.each(variants.slice(0, 2))(
		'leaves the open %s listbox without the error pair',
		(_, variant) => {
			stubMatchMedia(isNarrow)

			renderUI(
				<Field severity="error">
					<DatePicker {...variant} aria-label="Due date" defaultOpen />
				</Field>,
			)

			const listbox = screen.getByRole('listbox')

			expect(listbox).not.toHaveAttribute('aria-invalid')

			expect(listbox).not.toHaveAttribute('data-invalid')
		},
	)
})

describe('DatePicker + Form', () => {
	it('binds a single date: seeds from defaultValues and submits the picked date', async () => {
		const onSubmit = vi.fn()

		const user = setupUser()

		const { container } = renderUI(
			<Form defaultValues={{ when: new Date(2025, 5, 15) }} onSubmit={onSubmit}>
				<DatePicker name="when" aria-label="When" />
				<button type="submit">Submit</button>
			</Form>,
		)

		const trigger = getSlot<HTMLButtonElement>(container, 'datepicker-button')

		// Seeded from the form store: the trigger shows a formatted date.
		expect(trigger).not.toHaveTextContent('Select a date')

		// Single selection commits synchronously (setValue then close), so the
		// bound field holds the pick by submit time.
		await user.click(trigger)

		await user.click(findDay(20))

		await user.click(screen.getByRole('button', { name: 'Submit' }))

		const submitted = onSubmit.mock.calls[0]?.[0].when as Date

		expect(submitted.getMonth()).toBe(5)

		expect(submitted.getDate()).toBe(20)
	})

	it('binds a date range: seeds from defaultValues', () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ span: [new Date(2025, 5, 10), new Date(2025, 5, 15)] as [Date, Date] }}
			>
				<DatePicker range name="span" aria-label="Span" />
			</Form>,
		)

		const trigger = getSlot<HTMLButtonElement>(container, 'datepicker-button')

		// Seeded from the form store: the trigger shows both ends of the range.
		expect(trigger).toHaveTextContent('6/10/2025')

		expect(trigger).toHaveTextContent('6/15/2025')
	})

	it('binds a date range: writes the picked range back to the field', async () => {
		const onSubmit = vi.fn()

		const user = setupUser()

		const { container } = renderUI(
			<Form defaultValues={{ span: undefined as [Date, Date] | undefined }} onSubmit={onSubmit}>
				<DatePicker
					range
					name="span"
					aria-label="Span"
					defaultValue={[new Date(2025, 5, 1), new Date(2025, 5, 2)]}
				/>
				<button type="submit">Submit</button>
			</Form>,
		)

		const trigger = getSlot<HTMLButtonElement>(container, 'datepicker-button')

		await user.click(trigger)

		// Two endpoints commit the range and close the popover; the value lands on
		// the closing click, with no dependence on the exit animation firing.
		await user.click(findDay(12))

		await user.click(findDay(18))

		await user.click(screen.getByRole('button', { name: 'Submit' }))

		const submitted = onSubmit.mock.calls[0]?.[0].span as [Date, Date]

		expect(submitted).toHaveLength(2)

		expect(submitted[0].getDate()).toBe(12)

		expect(submitted[1].getDate()).toBe(18)
	})
})

describe('DatePicker ref', () => {
	it('gives the ref the trigger button without `input`', () => {
		const ref = createRef<HTMLButtonElement>()

		const { container } = renderUI(<DatePicker ref={ref} />)

		expect(ref.current).toBe(getSlot(container, 'datepicker-button'))

		expect(ref.current).toBeInstanceOf(HTMLButtonElement)
	})

	it('gives the ref the typed input with `input`', () => {
		const ref = createRef<HTMLInputElement>()

		const { container } = renderUI(<DatePicker input ref={ref} />)

		expect(ref.current).toBe(getSlot(container, 'datepicker-input'))

		expect(ref.current).toBeInstanceOf(HTMLInputElement)
	})

	it('gives the ref the trigger button of a range', () => {
		const ref = createRef<HTMLButtonElement>()

		const { container } = renderUI(<DatePicker range ref={ref} />)

		expect(ref.current).toBe(getSlot(container, 'datepicker-button'))
	})

	it('gives the ref the trigger button of relative dates', () => {
		const ref = createRef<HTMLButtonElement>()

		const { container } = renderUI(<DatePicker relative ref={ref} />)

		expect(ref.current).toBe(getSlot(container, 'datepicker-button'))
	})
})

describe('DatePicker glass marker', () => {
	it('marks the glass content with the glass marker', async () => {
		renderUI(
			<GlassProvider>
				<DatePicker defaultOpen />
			</GlassProvider>,
		)

		const content = await vi.waitFor(() => getSlot(document.body, 'datepicker-content'))

		expect(content).toHaveAttribute('data-glass', '')

		expect(content).toHaveClass('group/glass')
	})
})

// Focus mode does not read the frame around the trigger, so plain text in the
// prefix describes the trigger, as on an Input.
describe('DatePicker affix text', () => {
	it('describes the trigger by the text of the prefix', () => {
		const { container } = renderUI(<DatePicker aria-label="Ship date" prefix="Due" />)

		expect(getSlot(container, 'datepicker-button')).toHaveAccessibleDescription('Due')
	})

	it('describes the field of input mode by the text of the prefix', () => {
		const { container } = renderUI(<DatePicker aria-label="Ship date" prefix="Due" input />)

		expect(getSlot(container, 'datepicker-input')).toHaveAccessibleDescription('Due')
	})

	it('marks the prefix text disabled for AT while the picker is disabled', () => {
		renderUI(<DatePicker aria-label="Ship date" prefix="Due" disabled />)

		expect(screen.getByText('Due')).toHaveAttribute('aria-disabled', 'true')
	})
})
