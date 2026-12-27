'use client'

import type { FocusEvent, RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useFormUnreadText } from '../../primitives/form/context'
import { useIntl } from '../../primitives/intl/context'
import { useLocale } from '../../providers/locale/context'
import { isWindowBlur } from '../../utilities/is-window-blur'
import { orderDates, sameDay } from '../calendar/calendar-utilities'
import { useControlTypedVerdict } from '../control/use-control-typed-verdict'
import { resolveDateInputFormat } from '../date-input/date-input-utilities'
import type { DatePickerRangeProps } from './date-picker'

/** An end of a range, by the name of its field. @internal */
export type RangeEnd = 'start' | 'end'

/** The dates of the two fields, each in the field where the reader typed it. @internal */
export type RangeDraft = Record<RangeEnd, Date | null>

/** The value of the picker, which has the two ends or is empty. @internal */
type RangeValue = readonly [Date, Date] | null | undefined

type DatePickerRangeDraftOptions = {
	name: string | undefined
	value: RangeValue
	setValue: (value: [Date, Date] | undefined) => void
	format: DatePickerRangeProps['format']
	disabled: boolean
	/** The input of the end field. */
	endRef: RefObject<HTMLInputElement | null>
}

/** Gives the range of the two fields, with the earlier day first, or `undefined` while one of them holds no date. */
function toRange({ start, end }: RangeDraft): [Date, Date] | undefined {
	return start && end ? orderDates(start, end) : undefined
}

/** Gives the date of each field for a value. */
function toDraft(value: RangeValue): RangeDraft {
	const [start, end] = value ?? [null, null]

	return { start, end }
}

/** Whether two values hold the same two days, or are both empty. */
function sameRange(a: RangeValue, b: RangeValue): boolean {
	if (!a || !b) return !a && !b

	return sameDay(a[0], b[0]) && sameDay(a[1], b[1])
}

/**
 * The typed start and end of a range {@link DatePicker} in `input` mode. A
 * range is a value only when it has its two ends. Thus the draft holds the date
 * of one field until the other field has a date too.
 *
 * @remarks
 * Two dates in the wrong order make a range at once, but each date stays in its
 * field while the reader types. The fields show the ends in order when the
 * focus leaves them. A value from outside, such as a pick in the calendar,
 * drops the draft.
 *
 * The reader closes the entry when the focus leaves the fields, with Enter, or
 * with a close of the calendar. When only one field then holds a date, the
 * picker refuses the empty one, as {@link DateInput} refuses a date that is not
 * complete. An enclosing `Form` then refuses a submit, so it does not lose the
 * date of the other field. When the owner of a controlled value kept its range,
 * the fields show that range again, with no error.
 *
 * @returns The date of each field, `missing` (the field with no date while the
 * other holds one), `refused` (whether the picker refuses that field), `setEnd`, `order` for an open of the calendar, `settle` for the blur of the group, `close` for each
 * other close of the entry, `reopen` for an edit, `drop` for a reset, the ref of
 * the start input, and the `message` with its `describedBy`.
 * @internal
 */
export function useDatePickerRangeDraft({
	name,
	value,
	setValue,
	format,
	disabled,
	endRef,
}: DatePickerRangeDraftOptions) {
	const [draft, setDraft] = useState<RangeDraft | null>(null)

	// Whether the reader finished the entry: the focus left the fields, Enter, or
	// a close of the calendar. The next edit opens it again.
	const [closed, setClosed] = useState(false)

	// The range before the draft lost it, for the draft of an enclosing Form.
	const [lastValue, setLastValue] = useState<readonly [Date, Date]>()

	const startRef = useRef<HTMLInputElement>(null)

	const { defaultMessage } = resolveDateInputFormat(
		useIntl(),
		format,
		useLocale().locale,
		undefined,
	)

	const verdict = useControlTypedVerdict({
		describedBy: undefined,
		message: defaultMessage,
		unread: { name, issue: defaultMessage, dropped: true, disabled },
	})

	const drop = () => {
		setDraft(null)

		setClosed(false)
	}

	// The store of a Form gives the new value one render after the draft. So an
	// old value does not drop the draft. A new value from outside the two fields
	// does. A range that its owner kept does too, at the close of the entry.
	const [seen, setSeen] = useState(value)

	const changed = !sameRange(value, seen)

	if (changed) setSeen(value)

	const yields = changed || (closed && value != null)

	if (draft && yields && !sameRange(value, toRange(draft))) drop()

	const dates: RangeDraft = draft ?? toDraft(value)

	const held = dates.start ?? dates.end

	const partial = held !== null && toRange(dates) === undefined

	useFormUnreadText(partial && !disabled ? name : undefined, held?.toISOString() ?? '', lastValue)

	const setEnd = (end: RangeEnd, date: Date | null) => {
		const next = { ...dates, [end]: date }

		if (value) setLastValue(value)

		setDraft(next)

		setValue(toRange(next))
	}

	// The fields show a complete draft in day order, as the value holds it. The
	// blur of an input can commit its date in the same event, so the update reads
	// the newest draft.
	const order = () => setDraft((current) => (current && toRange(current) ? null : current))

	const settle = (event: FocusEvent<HTMLElement>, open: boolean) => {
		if (isWindowBlur(event) || event.currentTarget.contains(event.relatedTarget)) return

		order()

		// The open calendar has the focus, and a pick gives the two ends.
		if (!open) setClosed(true)
	}

	const close = useCallback(() => setClosed(true), [])

	const { setInvalid } = verdict

	const emptyRef = dates.start ? endRef : startRef

	// The verdict follows the commit of the dates: the blur or the Enter that
	// closes the entry can also commit the date of a field. A field with text that
	// is no date shows its own message.
	useLayoutEffect(() => {
		setInvalid(closed && partial && emptyRef.current?.value === '')
	}, [closed, partial, emptyRef, setInvalid])

	let missing: RangeEnd | undefined

	if (partial) missing = dates.start ? 'end' : 'start'

	return {
		...dates,
		missing,
		refused: verdict.invalid,
		setEnd,
		drop,
		close,
		reopen: () => setClosed(false),
		order,
		settle,
		startRef,
		endRef,
		describedBy: verdict.describedBy,
		message: verdict.message,
	}
}
