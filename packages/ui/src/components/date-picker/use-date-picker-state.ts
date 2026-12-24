'use client'

import type { DateDuration } from '@internationalized/date'
import { useComposedRefs } from 'motion/react'
import type { KeyboardEvent } from 'react'
import { useCallback, useId, useMemo, useRef, useState } from 'react'

import { useHydrated } from '../../hooks/use-hydrated'
import { useLocale } from '../../providers/locale/context'
import type { CalendarActive, CalendarInternalHandle } from '../calendar/calendar-internal'
import { dayOptionId } from '../calendar/calendar-utilities'
import type { PickerResetOption } from '../control/use-control-picker-field'
import { useControlPickerField } from '../control/use-control-picker-field'
import { useControlPickerPopover } from '../control/use-control-picker-popover'
import { formatDateValue } from '../date-input/date-input-utilities'
import type { DatePickerBaseProps, DatePickerSingleProps } from './date-picker'
import {
	clampDate,
	formatDate,
	resolveFooter,
	serverLabel,
	startOfDay,
	stepDate,
} from './date-picker-utilities'
import { useDatePickerGridEntry, useDatePickerGridEntryFocus } from './use-date-picker-grid-entry'
import type { FooterButton } from './use-date-picker-keyboard'
import { useDatePickerKeyboard } from './use-date-picker-keyboard'

/**
 * The trigger label of a single date: empty with no date, and else the date in
 * the pinned `format`, or in the locale of the provider. With no locale, the
 * trigger shows the label in a skeleton before hydration (`pending`).
 *
 * @internal
 */
function dateLabel(
	value: Date | null | undefined,
	format: Parameters<typeof formatDateValue>[1] | undefined,
	ambient: ReturnType<typeof useLocale>,
): string {
	if (!value) return ''

	if (format) return formatDateValue(value, format)

	return formatDate(value, ambient.locale, ambient.dateFormat)
}

/**
 * Single-date state for {@link DatePicker}: Form/Control binding, popover
 * open/active wiring, the keyboard handler, and the clear/today footer.
 *
 * The keyboard handler drives a highlight of the grid (`active`) only in
 * `input` mode, where DOM focus stays in the text field. Without `input`, the
 * open moves DOM focus to the day of `entryFocusRef`, and the calendar owns
 * the keys of the dialog. The trigger then takes only the keys that open it.
 *
 * @returns Trigger props (`triggerId`, `dialogId`, `displayValue`, `disabled`,
 * `readOnly`, `invalid`, …) and popover plumbing (`open`, `onOpenChange`,
 * `setReference`, `setFloating`, `floatingStyles`, floating-ui prop getters,
 * `context`). It also returns the keyboard handler `onTriggerKeyDown`, the
 * `calendar`/`footer` prop bundles for the open dialog, `entryFocusRef`, and
 * `onReferenceBlur`, which marks the bound field touched.
 * @internal
 */
export function useDatePickerState({
	name,
	value: valueProp,
	defaultValue,
	onValueChange,
	onReset,
	min,
	max,
	isDayDisabled,
	footer,
	placement = 'bottom-start',
	disabled,
	readOnly,
	required,
	id,
	'aria-describedby': ariaDescribedBy,
	'aria-labelledby': ariaLabelledby,
	invalid,
	open: openProp,
	defaultOpen,
	onOpenChange: onOpenChangeProp,
	input = false,
	format,
	dateText,
}: DatePickerBaseProps & DatePickerSingleProps & PickerResetOption) {
	// Without a `format`, the trigger label reads the same ambient locale as the
	// Calendar beside it.
	const ambient = useLocale()

	// The id of the day listbox. Each day takes an id from it. `input` mode keeps
	// DOM focus on the DateInput and drives the calendar via the
	// active-descendant pattern: the input's `aria-controls` points at the day
	// listbox and its `aria-activedescendant` at the id of the highlighted day.
	// Without `input`, the open finds the day to focus by its id.
	const listboxId = useId()

	// Binds the selected date to an enclosing Form field by `name`, and resolves
	// the Control cascade. `setValue` writes nothing while readOnly is on.
	const { value, setValue, setTouched, field } = useControlPickerField<Date>({
		name,
		value: valueProp,
		defaultValue,
		onValueChange,
		onReset,
		disabled,
		readOnly,
		required,
		id,
		'aria-describedby': ariaDescribedBy,
		'aria-labelledby': ariaLabelledby,
		invalid,
	})

	// The native input of the DateInput in `input` mode. The dialog opens with
	// focus on it, and a close returns focus to it. Without `input`, the focus
	// home is unset, and the dialog and the trigger keep their defaults.
	const inputRef = useRef<HTMLInputElement>(null)

	const focusHomeRef = input ? inputRef : undefined

	const [active, setActive] = useState<CalendarActive | null>(null)

	// Each open and each close drops the highlight of the keyboard model.
	const clearActive = useCallback(() => setActive(null), [])

	const {
		open,
		openPicker: openCalendar,
		closePicker: closeCalendar,
		onOpenChange,
		onReferenceBlur,
		triggerRef,
		refs,
		getReference,
		setReference,
		dialogId,
		returnFocusRef,
		floatingStyles,
		getReferenceProps,
		getFloatingProps,
		context,
	} = useControlPickerPopover({
		placement,
		open: openProp,
		defaultOpen,
		onOpenChange: onOpenChangeProp,
		readOnly: field.readOnly,
		setTouched,
		onOpen: clearActive,
		onClose: clearActive,
		returnFocusTo: focusHomeRef,
	})

	const calendarRef = useRef<CalendarInternalHandle>(null)

	const footerRef = useRef<HTMLDivElement>(null)

	const entryFocusRef = useDatePickerGridEntryFocus(listboxId, calendarRef)

	// With no value, the cursor starts on today. A `min` or a `max` only bounds it.
	const { getInitialActiveDate, getViewEntryDate } = useDatePickerGridEntry(
		value,
		min,
		max,
		calendarRef,
	)

	// A step of days or months starts on `from`, the day that the key handler
	// gives, and stays between `min` and `max`.
	const moveGrid = useCallback(
		(step: DateDuration, from: Date) => clampDate(stepDate(from, step), min, max),
		[min, max],
	)

	// The keys select through here and not through the calendar, so the day
	// rule of the calendar does not stop them. A day that the rule disables
	// selects nothing, and the calendar stays open.
	const handleSelect = useCallback(
		(date: Date) => {
			if (isDayDisabled?.(date)) return

			setValue(date)

			closeCalendar()
		},
		[closeCalendar, setValue, isDayDisabled],
	)

	const handleClear = useCallback(() => {
		setValue(undefined)

		closeCalendar()
	}, [closeCalendar, setValue])

	const handleSelectToday = useCallback(() => {
		// Clamp so the footer Today action can never commit a date outside the
		// min/max bounds (every other entry path is already bounds-checked).
		handleSelect(clampDate(new Date(), min, max))
	}, [handleSelect, min, max])

	const onFooterActivate = useCallback(
		(kind: FooterButton) => {
			if (kind === 'clear') handleClear()
			else handleSelectToday()
		},
		[handleClear, handleSelectToday],
	)

	// Footer toggles default on; a `false` drops the button from the rendered
	// toolbar and the keyboard model alike, since `footerButtons` feeds both.
	// readOnly drops the whole footer, because its buttons cannot write a value.
	const { clear: showClear, today: showToday } = resolveFooter(footer)

	const footerButtons = useMemo<FooterButton[]>(() => {
		if (field.readOnly) return []

		const today = new Date()

		// Offer Today only when today is selectable; out of range it would commit
		// a clamped boundary day, not today, so suppress it instead. A day that
		// `isDayDisabled` disables would commit nothing. The rule gets the start
		// of the day, as the press and the calendar cells give it.
		const todaySelectable =
			clampDate(today, min, max).getTime() === startOfDay(today).getTime() &&
			!isDayDisabled?.(startOfDay(today))

		const buttons: FooterButton[] = []

		if (showToday && todaySelectable) buttons.push('today')

		if (showClear && value != null) buttons.push('clear')

		return buttons
	}, [field.readOnly, value, min, max, isDayDisabled, showClear, showToday])

	// Captures the dialog for `useDatePickerInputTab`'s reference-side handler.
	const floatingRef = useRef<HTMLElement | null>(null)

	const setFloating: (node: HTMLElement | null) => void = useComposedRefs(
		floatingRef,
		refs.setFloating,
	)

	const onTriggerKeyDown = useDatePickerKeyboard({
		disabled: field.disabled,
		open,
		input,
		active,
		setActive,
		openCalendar,
		closeCalendar,
		moveGrid,
		getInitialActiveDate,
		getViewEntryDate,
		handleSelect,
		calendarRef,
		footerButtons,
		onFooterActivate,
	})

	// With a locale, the label shows from the first paint, as in `Calendar`. A
	// text of the server needs the locale too. With no locale, the label of
	// `Intl` waits for hydration, and the trigger shows a skeleton of it until
	// then. A pinned `format` writes no `Intl` text.
	const hydrated = useHydrated()

	const serverText = value ? serverLabel(dateText, value, value, ambient.locale) : undefined

	const pending = value != null && !format && !hydrated && ambient.locale === undefined

	return {
		...field,
		dialogId,
		returnFocusRef,
		value,
		setValue,
		hasValue: value != null,
		onClear: handleClear,
		// A pinned `format` writes the label as the typed field writes the date.
		displayValue: serverText ?? dateLabel(value, format, ambient),
		pending,
		open,
		onOpenChange,
		onReferenceBlur,
		onTriggerKeyDown,
		listboxId,
		entryFocusRef,
		// Active-descendant wiring for the DateInput while `input` mode keeps focus
		// on it: `aria-controls` names the day listbox once open, and
		// `aria-activedescendant` names the id of the highlighted day, so each move
		// changes the attribute. It drops when there is no grid highlight, so the
		// header/footer zones and the closed state clear it.
		// A text edit drops the highlight, so Enter commits the typed date and not
		// the highlighted day. The keydown handler stays outside the bundle,
		// because the dialog also composes it.
		inputProps: {
			'aria-controls': open ? listboxId : undefined,
			'aria-activedescendant':
				active?.zone === 'grid' ? dayOptionId(listboxId, active.date) : undefined,
			onInput: clearActive,
		},
		setReference,
		setFloating,
		getReference,
		triggerRef,
		inputRef,
		focusHomeRef,
		floatingRef,
		floatingStyles,
		getReferenceProps,
		getFloatingProps,
		context,
		calendar: {
			value: value ?? null,
			// A press, not a change: a press of the selected day closes too.
			onDayClick: handleSelect,
			active: open ? active : null,
			calendarRef,
			footerRef,
		},
		footer: {
			active,
			footerButtons,
			onClear: handleClear,
			onToday: handleSelectToday,
			footerRef,
			onKeyDown: (event: KeyboardEvent<HTMLElement>) => calendarRef.current?.footerKeyDown(event),
		},
	}
}
