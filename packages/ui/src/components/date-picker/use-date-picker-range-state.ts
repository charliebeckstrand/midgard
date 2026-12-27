'use client'

import type { KeyboardEvent } from 'react'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { useHydrated } from '../../hooks/use-hydrated'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { useLocale } from '../../providers/locale/context'
import { resolveLocale } from '../../utilities/resolve-locale'
import type { CalendarInternalHandle } from '../calendar/calendar-internal'
import { formatDayName, sameDayOrEmpty } from '../calendar/calendar-utilities'
import { useCalendarRangeSelection } from '../calendar/use-calendar-range-selection'
import { useControlName } from '../control/use-control-name'
import { useControlPickerField } from '../control/use-control-picker-field'
import { useControlPickerPopover } from '../control/use-control-picker-popover'
import type { DatePickerBaseProps, DatePickerRangeProps } from './date-picker'
import { datePickerMessages } from './date-picker-messages'
import { formatRange, resolveFooter, serverLabel } from './date-picker-utilities'
import { useDatePickerGridEntryFocus } from './use-date-picker-grid-entry'
import type { FooterButton } from './use-date-picker-keyboard'
import { handleClosedKey } from './use-date-picker-keyboard'
import type { RangeDraft, RangeEnd } from './use-date-picker-range-draft'
import { useDatePickerRangeDraft } from './use-date-picker-range-draft'

/**
 * The trigger label of a range: empty with no range, and else the range in the
 * locale of the provider. With no locale, the trigger shows the label in a
 * skeleton before hydration (`pending`).
 *
 * @internal
 */
function rangeLabel(
	value: readonly [Date, Date] | null | undefined,
	ambient: ReturnType<typeof useLocale>,
): string {
	if (!value) return ''

	return formatRange(value[0], value[1], ambient.locale, ambient.dateFormat)
}

/** The dates of a move of one end: the date of the other field, which stays, and the date of the field itself. @internal */
type RangeMove = { fixed: Date | null; from: Date | null }

/** Gives the move of `end` for the dates of the two fields. */
function moveEnds({ start, end: last }: RangeDraft, end: RangeEnd): RangeMove {
	return end === 'start' ? { fixed: last, from: start } : { fixed: start, from: last }
}

/** Whether the dates of the two fields are not the days of `move`. */
function isStale(move: RangeMove | null, ends: RangeMove): boolean {
	return !!move && !(sameDayOrEmpty(move.fixed, ends.fixed) && sameDayOrEmpty(move.from, ends.from))
}

/**
 * Range state for {@link DatePicker}: a two-tap start/end selection by the
 * rules of `useCalendarRangeSelection`, committed as `[Date, Date]` through
 * the Form/Control binding. It also holds popover wiring, the key handler of
 * the closed trigger, and the clear footer. With `input`, `draft` holds the
 * typed ends ({@link useDatePickerRangeDraft}), and `openEnd` opens the
 * calendar to move one of the two. In the open dialog, DOM focus moves through the days, and the
 * calendar owns the keys. The focus of a day previews the end of the range, as
 * a hover does. The first press announces the start and asks for the end.
 *
 * @remarks
 * Selection commits the `[Date, Date]` immediately. The trigger label and any
 * `onValueChange` therefore update on the click that closes the popover, rather
 * than after its exit animation. The in-progress reducer state (the pinned start
 * and previewed end) stays until the next open. Both endpoints therefore stay
 * rendered through the exit animation, instead of snapping to the freshly
 * committed value mid-fade. Each open starts a new pick, also an open by the
 * owner of a controlled `open`. When that owner keeps the calendar open, the
 * next press after a finished pick starts a new one.
 *
 * @returns Trigger props, popover plumbing, `onTriggerKeyDown`,
 * `onFieldKeyDown` (the same for a typed field), `openEnd`, the refs of the two
 * calendar buttons, `activeEnd` (the
 * end whose field opened the calendar last), `entryFocusRef` (the day that gets focus on open), and the
 * `calendar`/`footer` prop bundles. `calendar` exposes
 * `rangeStart`/`rangeEnd`/`hoverDate` for the in-progress selection.
 * @internal
 */
export function useDatePickerRangeState({
	name: nameProp,
	value: valueProp,
	defaultValue,
	onValueChange,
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
	dateText,
	input = false,
	format,
	onReset,
}: DatePickerBaseProps &
	DatePickerRangeProps & {
		/** Fires on a reset of the field. */
		onReset?: () => void
	}) {
	const name = useControlName(nameProp)

	// The trigger label reads the same ambient locale the Calendar beside it does.
	const ambient = useLocale()

	// Binds the committed range to an enclosing Form field by `name`. The
	// reducer holds only the in-progress selection; the final `[Date, Date]`
	// still commits through this cascade.
	const { value, setValue, setTouched, field } = useControlPickerField<[Date, Date]>({
		name,
		value: valueProp,
		defaultValue,
		onValueChange,
		onReset: () => {
			draft.drop()

			onReset?.()
		},
		disabled,
		readOnly,
		required,
		id,
		'aria-describedby': ariaDescribedBy,
		'aria-labelledby': ariaLabelledby,
		invalid,
	})

	const calendarRef = useRef<CalendarInternalHandle>(null)

	const footerRef = useRef<HTMLDivElement>(null)

	const endInputRef = useRef<HTMLInputElement>(null)

	// The id of the day listbox. Each day takes an id from it, and the open finds
	// the day to focus by that id.
	const listboxId = useId()

	const entryFocusRef = useDatePickerGridEntryFocus(listboxId, calendarRef)

	// The in-progress selection, by the range rules of the calendar. Its reset
	// waits for the next open, so the pinned start and previewed end survive the
	// exit animation rather than collapsing onto the committed value mid-fade.
	const {
		rangeStart,
		select,
		moveEnd,
		finished,
		reset: resetSelection,
		endpoints,
	} = useCalendarRangeSelection(value)

	const [activeEnd, setActiveEnd] = useState<RangeEnd>('end')

	// The move that the calendar shows, or `null` while no field opened it.
	// `picked` is the first press of a new range, which a change of the field keeps.
	const [move, setMove] = useState<(RangeMove & { picked: Date | null }) | null>(null)

	const startButtonRef = useRef<HTMLButtonElement>(null)

	const endButtonRef = useRef<HTMLButtonElement>(null)

	const draft = useDatePickerRangeDraft({
		name,
		value,
		setValue,
		format,
		disabled: field.disabled,
		endRef: endInputRef,
	})

	const {
		open,
		openPicker: openCalendar,
		closePicker: closeCalendar,
		onOpenChange,
		onReferenceBlur,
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
		onClose: draft.close,
		returnFocusTo: input ? { start: draft.startRef, end: endInputRef }[activeEnd] : undefined,
	})

	// The dates of the two fields can change while the calendar is open, because
	// the reader can type in a field. The open itself can also commit a partial
	// entry (`openEnd`). The pick then starts again from the new dates. It also
	// starts again at each open.
	const ends = moveEnds(draft, activeEnd)

	const [wasOpen, setWasOpen] = useState(open)

	if (open !== wasOpen) {
		setWasOpen(open)

		if (!open) setMove(null)
	}

	const restarts = !wasOpen || isStale(move, ends)

	if (open && restarts) {
		resetSelection()

		if (move) {
			setMove({ ...ends, picked: null })

			moveEnd(ends.fixed, ends.from)
		}
	}

	// Opens the calendar to move one end. The date of the other field stays, so one
	// press gives the range. While the other field is empty, no date can stay. The
	// calendar then opens on the date of the field, and takes the two presses of a
	// new range.
	const openEnd = (end: RangeEnd) => {
		if (field.readOnly) return

		// The open takes the focus from the field that the reader types in. The
		// button takes it first, so that field commits its text here, and the first
		// render of the calendar has the final dates. A later change of a date can
		// unmount the day that has the focus.
		if (document.activeElement instanceof HTMLInputElement) {
			focusFromInput(end === 'start' ? startButtonRef.current : endButtonRef.current)
		}

		draft.order()

		const next = moveEnds(draft, end)

		// After the first press of a new range, that day stays, and the next press
		// gives the other end.
		const picked = open ? (rangeStart ?? move?.picked ?? null) : null

		const start = () => {
			setActiveEnd(end)

			openCalendar()

			setMove({ ...next, picked })

			if (picked) moveEnd(picked, null)
			else moveEnd(next.fixed, next.from)
		}

		if (!open) {
			start()

			return
		}

		// The other field takes over the open calendar. The view can move, which
		// unmounts the focused day, so the focus goes to the entry day at once. A
		// view with no enabled day has no entry, and the dialog takes the focus.
		flushSync(start)

		focusFromInput(entryFocusRef.current ?? document.getElementById(dialogId))
	}

	const handleClear = useCallback(() => {
		setValue(undefined)

		closeCalendar()
	}, [closeCalendar, setValue])

	const handleSelect = useCallback(
		(date: Date) => {
			// readOnly also keeps the in-progress selection, which a controlled
			// `open` can show.
			if (field.readOnly) return

			const range = select(date)

			if (range === null) return

			// The selection pins the end, so the span stays rendered through the
			// exit animation. The commit runs now: the trigger and `onValueChange`
			// update on this click instead of waiting for the end of the exit.
			setValue(range)

			closeCalendar()
		},
		[closeCalendar, field.readOnly, select, setValue],
	)

	// The field has its own clear button, so the footer is off by default. Its
	// `clear` gates the only footer button this variant has.
	// readOnly drops it, because the button cannot write a value.
	// A finished pick keeps it away, so it does not come in during the exit.
	const showClear =
		!field.readOnly &&
		resolveFooter(footer ?? false).clear &&
		rangeStart === null &&
		!finished &&
		value != null

	const footerButtons = useMemo<FooterButton[]>(() => (showClear ? ['clear'] : []), [showClear])

	// The trigger takes keys only while closed: the open dialog is modal and holds
	// the focus.
	const onTriggerKeyDown = useCallback(
		(event: KeyboardEvent<HTMLElement>) => {
			if (!field.disabled && !open) handleClosedKey(event, openCalendar, false)
		},
		[field.disabled, open, openCalendar],
	)

	const onFieldKeyDown = (end: RangeEnd, event: KeyboardEvent<HTMLElement>) => {
		if (!field.disabled && !open) handleClosedKey(event, () => openEnd(end), true)
	}

	// The first press sets the start and the dialog stays open. A screen reader
	// then hears the start and that the next press sets the end (WCAG 4.1.3).
	const intl = useIntl()

	useA11yAnnouncements(
		rangeStart
			? intl.formatMessage(datePickerMessages.rangeStartSet, {
					date: formatDayName(rangeStart, resolveLocale(ambient.locale)),
				})
			: null,
	)

	// With a locale, the label shows from the first paint, as in `Calendar`. A
	// text of the server needs the locale too. With no locale, the label waits
	// for hydration, and the trigger shows a skeleton of it until then.
	const hydrated = useHydrated()

	const serverText = value ? serverLabel(dateText, value[0], value[1], ambient.locale) : undefined

	return {
		...field,
		dialogId,
		returnFocusRef,
		hasValue: value != null,
		onClear: handleClear,
		displayValue: serverText ?? rangeLabel(value, ambient),
		pending: value != null && !hydrated && ambient.locale === undefined,
		open,
		onOpenChange,
		onReferenceBlur,
		onTriggerKeyDown,
		onFieldKeyDown,
		openEnd,
		startButtonRef,
		endButtonRef,
		activeEnd,
		setReference,
		setFloating: refs.setFloating,
		getReference,
		floatingStyles,
		getReferenceProps,
		getFloatingProps,
		context,
		calendar: {
			...endpoints,
			// A press, not a change: the second press of a range commits it.
			onDayClick: handleSelect,
			calendarRef,
			listboxId,
			footerRef,
		},
		entryFocusRef,
		draft,
		footer: {
			active: null,
			footerButtons,
			onClear: handleClear,
			footerRef,
			onKeyDown: (event: KeyboardEvent<HTMLElement>) => calendarRef.current?.footerKeyDown(event),
		},
	}
}
