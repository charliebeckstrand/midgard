'use client'

import { Calendar as CalendarIcon } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { isForwardDelete } from '../../hooks/use-formatted-input'
import { usePendingCaret } from '../../hooks/use-pending-caret'
import { useFormUnreadText } from '../../primitives/form/context'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useIntl } from '../../primitives/intl/context'
import { formatIntlDatePattern } from '../../primitives/intl/intl-date-pattern'
import type { IntlShape } from '../../primitives/intl/types'
import { useLocale } from '../../providers/locale/context'
import { isComposing } from '../../utilities/is-composing'
import { isWindowBlur } from '../../utilities/is-window-blur'
import { resolveOption } from '../../utilities/resolve-option'
import { toAsciiDigits } from '../../utilities/to-ascii-digits'
import { isDayInRange, sameDayOrEmpty } from '../calendar/calendar-utilities'
import type { FieldValidity } from '../control/types'
import { useControlLabelRef } from '../control/use-control-label-ref'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlTypedVerdict } from '../control/use-control-typed-verdict'
import { Icon } from '../icon'
import type { InputProps } from '../input'
import { Input } from '../input'
import type { ClearableOptions } from '../input/input-clearable'
import { useDateInputNameContext } from './context'
import { dateInputMessages } from './date-input-messages'
import type { DateInputFormat } from './date-input-utilities'
import {
	editDateText,
	formatDateValue,
	outOfRangeMessage,
	padDateText,
	parseDateText,
	resolveDateInputFormat,
} from './date-input-utilities'
import { useDateInputOverride } from './use-date-input-override'

/**
 * Props for {@link DateInput}. Extends {@link InputProps} but takes over the
 * native `value`/`defaultValue`/`onChange`/`min`/`max` with `Date`-typed,
 * masking-aware equivalents and fixes `type`/`inputMode`.
 */
export type DateInputProps = Omit<
	InputProps,
	| 'type'
	| 'inputMode'
	| 'value'
	| 'defaultValue'
	| 'onChange'
	| 'onValueChange'
	| 'min'
	| 'max'
	| 'clearable'
	| 'invalid'
	| 'autoComplete'
> & {
	/**
	 * The `autocomplete` token of the input, such as `bday`. The prop wins over
	 * the `autoComplete` of an enclosing `<Control>`.
	 * @defaultValue the `autoComplete` of the enclosing `<Control>`, else `'off'`.
	 */
	autoComplete?: InputProps['autoComplete']
	/**
	 * Forces the invalid state. When omitted, the typed entry, the bound form field, and the enclosing Control set it.
	 * @defaultValue `false`, or `true` while the typed entry is not a valid date. A form error or an `error` severity of the enclosing Control also sets it.
	 */
	invalid?: boolean
	/** Controlled date. `null` keeps the field controlled with no current value. */
	value?: Date | null
	/** Initial date when uncontrolled and not form-bound. */
	defaultValue?: Date
	/** Fires when the text becomes a complete in-range date, with the parsed Date, and with `null` when it stops being one. */
	onValueChange?: (value: Date | null) => void
	/**
	 * Fires when the text changes and on blur, with the field's verdict on the
	 * typed text.
	 *
	 * The field already holds that verdict (it is what renders the error Message
	 * and sets `aria-invalid`) and kept it. The `onValueChange` cannot stand in.
	 * It emits `null` for a cleared field, a half-typed date, and an
	 * unparsable one alike. A caller therefore cannot tell "not finished" from
	 * "wrong". The `isValid` says the text parses to a complete in-range date. The
	 * `isPotentiallyValid` says it can still become one, so a growing entry is
	 * potentially valid until it is both complete and refused. A value that arrives
	 * from outside clears any refusal, and reports the verdict it left behind. A
	 * form reset or a calendar pick is such a value. The field's own `aria-invalid`
	 * and the reported verdict therefore never disagree. `CreditCardInputExpiry`
	 * ships this callback on the same payload, and names this field as its model.
	 */
	onValidityChange?: (validity: FieldValidity) => void
	/**
	 * Pattern that masks and parses the typed text.
	 *
	 * @defaultValue `'MM/DD/YYYY'` in an `en-US` locale. The locale of the
	 * enclosing `<LocaleProvider>`, or else of the runtime, sets the layout:
	 * `'DD/MM/YYYY'` for a day-first locale, and `'YYYY-MM-DD'` for a
	 * year-first one.
	 */
	format?: DateInputFormat
	/** Earliest accepted day; a complete date before it marks the input invalid and emits `null`. */
	min?: Date
	/** Latest accepted day; a complete date after it marks the input invalid and emits `null`. */
	max?: Date
	/**
	 * Rejects single days between `min` and `max`. A complete date for which it
	 * returns `true` marks the input invalid and emits `null`, as a date
	 * outside `min` and `max` does. A `DatePicker` gives it the day rule of its
	 * calendar in `input` mode.
	 */
	isDayDisabled?: (date: Date) => boolean
	/**
	 * Renders a clear button before the suffix whenever the field holds any text,
	 * including a partial, not-yet-complete entry. Clearing empties the field,
	 * emits `null`, and returns focus to the input. In a `DatePicker`'s
	 * `input` mode this clears the picker itself through the bound `onValueChange`.
	 * The `label` option names the button, by default `'Clear date'` in the
	 * language of the reader.
	 *
	 * @defaultValue true
	 */
	clearable?: boolean | ClearableOptions
	/**
	 * Error message shown while the typed entry is invalid, as an error
	 * `<Message>` with an id of its own, wired into the `aria-describedby` of the
	 * input, also outside a Field. A complete entry that parses to a real date
	 * but falls outside `min`/`max` instead shows a bound-specific message (e.g.
	 * "Enter a date on or after 06/01/2026."). A complete entry that
	 * `isDayDisabled` rejects shows "This date is not available.". Pass `null`
	 * (or `false`) to suppress each of them and supply your own.
	 *
	 * @defaultValue `` `Enter a valid date (${format}).` ``, in the language of the reader.
	 */
	invalidMessage?: ReactNode
}

/**
 * A text field that formats the typed digits as a date. A typed decimal digit
 * in the Basic Multilingual Plane, such as `٤` or `４`, becomes its ASCII digit. The pattern is
 * `format`, or else the field order of the ambient locale. Emits a `Date` via
 * `onValueChange` once the text is a complete, real, in-range date. Marks
 * itself invalid, and renders the `invalidMessage`, in four cases. A complete
 * entry does not parse, it falls outside `min`/`max`, `isDayDisabled` rejects
 * it, or blur leaves a partial entry behind. Controlled or uncontrolled via `value`/`defaultValue`, and
 * bound to an enclosing Form field by `name` (the stored value is the `Date`).
 *
 * @remarks
 * Falls back to an `aria-label` of `'Date'` only when nothing names it. It
 * yields to a Field `<Label>` from the first render, and to a native `<label>`
 * after each commit. The `placeholder` is not a programmatic name (WCAG 3.3.2 /
 * 4.1.2).
 * An edit before the end of the text changes only its own segment. A month or a
 * day that it leaves with one digit gets its zero when the entry closes.
 * An ISO date, such as `2026-01-05`, that a paste or an autofill puts in place of
 * the whole text reads as that date in each `format`.
 * A `Form` refuses a submit while the bound field marks its own text invalid,
 * and gives the field the issue of the text. With `invalidMessage={false}`, the
 * issue of a rule of the form wins.
 * Enter commits or renormalizes the current entry, as a blur does. The focus
 * stays in the input, and Enter still submits an enclosing form.
 * A blur of the window, such as a change of the browser tab, keeps the entry open.
 * A reset of the bound Form drops the typed text and its verdict, also when
 * the value stays the same. A controlled value that is set again to the same
 * instant does not, also as a new `Date`: remount the field with a new `key` to
 * drop the typed text. A controlled value that moves only the time of day
 * drops the typed text.
 *
 * @see {@link maskDateText} for the masking rules.
 * @see {@link editDateText} for an edit before the end of the text.
 * @see {@link parseDateText} for the parse/validation contract.
 */
export function DateInput({
	value,
	defaultValue,
	onValueChange,
	onValidityChange,
	format: formatProp,
	min,
	max,
	isDayDisabled,
	invalidMessage: invalidMessageProp,
	placeholder,
	invalid,
	suffix,
	clearable = true,
	autoComplete,
	disabled,
	readOnly,
	name: nameProp,
	ref,
	onBlur,
	onKeyDown,
	'aria-label': ariaLabel,
	'aria-describedby': ariaDescribedBy,
	...props
}: DateInputProps) {
	const name = useControlName(nameProp)

	const ambient = useLocale()

	const intl = useIntl()

	// Field order follows the ambient locale unless the caller pins it, so the
	// masked field agrees with the Calendar it pairs with inside a DatePicker.
	const { format, invalidMessage, defaultMessage } = resolveDateInputFormat(
		intl,
		formatProp,
		ambient.locale,
		invalidMessageProp,
	)

	// Text being edited; null means "derive the display from the value".
	const [editingText, setEditingText] = useState<string | null>(null)

	const {
		value: date,
		resetRef,
		setValue: setDate,
		setTouched,
	} = useFormValue<Date>(name, {
		value,
		defaultValue,
		onValueChange,
		// A reset to the same day is no external change for the override below, so
		// the reset ends the typed entry and its verdict here.
		onReset: () => dropEntry(),
	})

	const parse = (text: string): Date | undefined => {
		const parsed = parseDateText(text, format)

		return parsed && isDayAccepted(parsed, min, max, isDayDisabled) ? parsed : undefined
	}

	const text = editingText ?? (date === undefined ? '' : formatDateValue(date, format))

	const labelled = useControlLabelRef(intl.formatMessage(dateInputMessages.name), ref, ariaLabel)

	const typedMessage = resolveInvalidMessage(
		intl,
		text,
		format,
		invalidMessage,
		min,
		max,
		isDayDisabled,
	)

	// The rule of Input for its clear button. Any text counts, also a partial
	// entry that has no complete `Date` yet. The lock of the Input comes from
	// `useControlProps`, so a locked scope, such as a Form that submits, counts.
	const control = useControlProps({ autoComplete, disabled, readOnly })

	const locked = control.disabled || control.readOnly

	const pickerName = useDateInputNameContext()

	const fieldName = name ?? pickerName

	const verdict = useControlTypedVerdict({
		describedBy: ariaDescribedBy,
		// Resolved eagerly though only an invalid verdict shows it: gating it buys
		// one skipped parse of a ≤10-character text.
		message: typedMessage,
		unread: {
			name: fieldName,
			issue: typeof typedMessage === 'string' ? typedMessage : defaultMessage,
			dropped: true,
			disabled: control.disabled,
		},
		reportCleared: () => {
			onValidityChange?.({ isValid: date !== undefined, isPotentiallyValid: true })
		},
	})

	// Text with no date leaves the field empty, and the form must not take that
	// for a cleared field. A disabled field takes no edit, so its text does not count.
	const unread = isTextUnread(text, date)

	const [lastDate, setLastDate] = useState<Date>()

	useFormUnreadText(unread && !control.disabled ? fieldName : undefined, text, lastDate)

	// Drops the typed text and its verdict, so the field shows the value again.
	const dropEntry = () => {
		setEditingText(null)

		verdict.clear()
	}

	// An external change or a reset from the picker that holds the field
	// overrides any in-progress text. The hook keeps the last own commit, so it
	// can tell an external change (a calendar pick) apart from the echo of that
	// commit. A reset of the bound field goes through `onReset` above.
	const recordCommit = useDateInputOverride({
		date,
		editing: editingText !== null,
		onOverride: dropEntry,
	})

	/*
	 * The field's one verdict on the typed text, stated where both writers reach it.
	 *
	 * `closed` is what the caller means by "this entry is finished": a full-length
	 * mask on a keystroke, any non-empty text on blur. A finished entry the parser
	 * refuses is the only wrong one: everything else can still become a date. The
	 * Message, `aria-invalid` and the report all come from this decision, so they
	 * cannot disagree.
	 */
	const settle = (parsed: Date | undefined, closed: boolean) => {
		const refused = closed && !parsed

		verdict.setInvalid(refused)

		onValidityChange?.({ isValid: Boolean(parsed), isPotentiallyValid: !refused })
	}

	const joinedRef = useComposedRefs(resetRef, labelled.ref)

	const { ref: setRefs, setCaret } = usePendingCaret(joinedRef)

	const clear = resolveOption(clearable, { label: intl.formatMessage(dateInputMessages.clear) })

	const clearShown = clear !== null && text !== '' && !locked

	const commit = (next: string): Date | undefined => {
		const parsed = parse(next)

		// Re-stating the held day is not a change; the value keeps its identity
		// (and any time of day it carries).
		if (!sameDayOrEmpty(parsed, date)) {
			recordCommit(parsed)

			setDate(parsed)
		}

		return parsed
	}

	// Closes the typed entry: on blur, and on Enter. It commits the text and marks
	// the field touched.
	const closeEntry = () => {
		if (editingText !== null) {
			// An edit before the end leaves a short month or day, which the close pads.
			const closed = padDateText(editingText, format)

			const parsed = commit(closed)

			// A parsed entry shows the canonical text of its value; a refused one
			// shows its padded text and reads invalid.
			setEditingText(parsed || closed === '' ? null : closed)

			// The close ends the entry, so a partial one is refused here where a
			// keystroke would have left it growing.
			settle(parsed, editingText !== '')
		}

		setTouched()
	}

	return (
		<>
			<Input
				ref={setRefs}
				data-slot="date-input"
				type="text"
				inputMode="numeric"
				aria-label={labelled.ariaLabel}
				placeholder={placeholder ?? formatIntlDatePattern(intl, format)}
				// The prop wins, then the Control, then 'off'. The default is not a
				// parameter default, because that counts as the prop and hides the
				// token of the Control.
				autoComplete={control.autoComplete ?? 'off'}
				disabled={disabled}
				readOnly={readOnly}
				clearable={clear ?? false}
				// The default calendar icon gives way to the clear button, so the
				// trailing glyph holds its place. A suffix of the consumer, such as the
				// calendar button of a DatePicker in `input` mode, stays beside it.
				suffix={clearShown ? suffix : (suffix ?? <Icon icon={CalendarIcon} />)}
				invalid={invalid ?? (verdict.invalid || undefined)}
				name={name}
				value={text}
				onChange={(event) => {
					const raw = toAsciiDigits(event.target.value)

					const { text: next, caret } = editDateText(
						{
							held: text,
							raw,
							cursor: event.target.selectionStart ?? raw.length,
							forward: isForwardDelete(event),
						},
						format,
					)

					setCaret(caret)

					setEditingText(next)

					if (!unread) setLastDate(date)

					// A complete entry the parser refuses is the only wrong one; a
					// growing entry can still become a date.
					settle(commit(next), next.length === format.length)
				}}
				// The commit and the touched mark run whatever the caller does
				// (CONVENTIONS.md §3.9).
				onBlur={composeEventHandlers(
					onBlur,
					(event) => {
						if (isWindowBlur(event)) setTouched()
						else closeEntry()
					},
					{ checkForDefaultPrevented: false },
				)}
				onKeyDown={composeEventHandlers(onKeyDown, (event) => {
					// Enter closes the entry as a blur does, and the focus stays in the
					// field. The default of Enter stays, so Enter submits an enclosing
					// form. Enter that confirms an input-method candidate closes nothing.
					if (event.key === 'Enter' && !isComposing(event)) closeEntry()
				})}
				{...props}
				aria-describedby={verdict.describedBy}
			/>

			{/* Visible feedback gated on the component's own detection, not the
			    external `invalid` prop. The input's aria-invalid comes from the
			    `invalid` prop above, never from this Message. `resolveInvalidMessage`
			    picks the bound- or format-specific text. */}
			{verdict.message}
		</>
	)
}

/** Whether the field holds text that gives no date. @internal */
function isTextUnread(text: string, date: Date | undefined): boolean {
	return text !== '' && date === undefined
}

/**
 * Whether the field takes `date`: it is between `min` and `max`, and
 * `isDayDisabled` does not reject it.
 *
 * @internal
 */
function isDayAccepted(
	date: Date,
	min: Date | undefined,
	max: Date | undefined,
	isDayDisabled: ((date: Date) => boolean) | undefined,
): boolean {
	return isDayInRange(date, min, max) && !isDayDisabled?.(date)
}

/**
 * Picks the visible invalid message for the current text. A complete entry that
 * parses to a real date but is rejected only by the bounds reports the bound, via
 * {@link outOfRangeMessage}. A complete entry in the bounds that `isDayDisabled`
 * rejects reports that the day is not available. Everything else, incomplete or
 * impossible, keeps the generic `invalidMessage`. A falsy `invalidMessage`
 * suppresses each of them.
 *
 * @internal
 */
function resolveInvalidMessage(
	intl: IntlShape,
	text: string,
	format: DateInputFormat,
	invalidMessage: ReactNode,
	min?: Date,
	max?: Date,
	isDayDisabled?: (date: Date) => boolean,
): ReactNode {
	if (!invalidMessage) return invalidMessage

	const completeDate = text.length === format.length ? parseDateText(text, format) : undefined

	if (completeDate === undefined || isDayAccepted(completeDate, min, max, isDayDisabled))
		return invalidMessage

	if (isDayInRange(completeDate, min, max)) return intl.formatMessage(dateInputMessages.unavailable)

	return outOfRangeMessage(intl, format, min, max) ?? invalidMessage
}
