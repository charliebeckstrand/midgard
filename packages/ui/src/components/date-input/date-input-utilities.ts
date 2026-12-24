import { CalendarDate, DateFormatter } from '@internationalized/date'
import type { ReactNode } from 'react'
import { fromCalendarDate } from '../../core/iso-day'
import { formatIntlDatePattern } from '../../primitives/intl/intl-date-pattern'
import type { IntlShape } from '../../primitives/intl/types'
import { getOrCompute } from '../../utilities/get-or-compute'
import { resolveLocale } from '../../utilities/resolve-locale'
import { dateInputMessages } from './date-input-messages'

/**
 * Supported date layout for {@link DateInput}: month/day/year order and the
 * segment separator. Drives masking, parsing, and the canonical display text.
 */
export type DateInputFormat = 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD'

/** One of the three date components. @internal */
type DatePart = 'month' | 'day' | 'year'

/** A single segment in a date layout. @internal */
type Segment = {
	part: DatePart
	length: number
	/** Highest value the segment can hold; at the end of the text, a digit that would exceed it pads the segment and carries over. */
	cap?: number
}

const monthSegment: Segment = { part: 'month', length: 2, cap: 12 }
const daySegment: Segment = { part: 'day', length: 2, cap: 31 }
const yearSegment: Segment = { part: 'year', length: 4 }

const layouts: Record<DateInputFormat, { separator: string; segments: Segment[] }> = {
	'MM/DD/YYYY': { separator: '/', segments: [monthSegment, daySegment, yearSegment] },
	'DD/MM/YYYY': { separator: '/', segments: [daySegment, monthSegment, yearSegment] },
	'YYYY-MM-DD': { separator: '-', segments: [yearSegment, monthSegment, daySegment] },
}

/** A full ISO date. Its year comes first in each locale. @internal */
const ISO_DATE = /^\s*(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})\s*$/

/**
 * Fixed reference instant for reading a locale's field order. Any date answers
 * the question; a constant one keeps the read deterministic. @internal
 */
const ORDER_REFERENCE = new Date(Date.UTC(2026, 0, 2))

/**
 * Locale tag → its layout. The answer has three possible values and depends on
 * nothing else. `DateInput` resolves it on every render, and so on every
 * keystroke, since it holds the editing text as state.
 *
 * @internal
 */
const layoutByLocale = new Map<string, DateInputFormat>()

/**
 * Resolves {@link DateInput}'s layout and its default invalid message together:
 * an unset `format` follows the ambient locale, and the message quotes whichever
 * layout won, in the language of `intl`. Only an absent message takes the default: `null` and `false`
 * suppress it, as the prop documents. `defaultMessage` is the default in each case, for a form that needs text.
 *
 * @remarks
 * The two resolutions travel together because the message quotes the layout, so
 * neither can be a default parameter once the layout depends on a hook. Kept out
 * of `DateInput` for its cognitive-complexity budget.
 *
 * @internal
 */
export function resolveDateInputFormat(
	intl: IntlShape,
	format: DateInputFormat | undefined,
	locale: string | undefined,
	invalidMessage: ReactNode,
): { format: DateInputFormat; invalidMessage: ReactNode; defaultMessage: string } {
	const resolved = format ?? localeDateInputFormat(locale)

	const defaultMessage = intl.formatMessage(dateInputMessages.invalid, {
		format: formatIntlDatePattern(intl, resolved),
	})

	// Only an absent message takes the default; `null`/`false` suppress it.
	return {
		format: resolved,
		invalidMessage: invalidMessage === undefined ? defaultMessage : invalidMessage,
		defaultMessage,
	}
}

/**
 * The supported layout whose field order matches `locale`, read from `Intl`'s
 * own part order for a numeric date:
 *
 * - year-first locales (ja-JP, sv-SE) take `YYYY-MM-DD`;
 * - day-first ones (en-GB, de-DE, fr-FR) take `DD/MM/YYYY`;
 * - the rest take `MM/DD/YYYY`.
 *
 * @remarks
 * Order alone is derived, not the locale's separator: de-DE writes `10.06.2026`
 * where this masks `10/06/2026`. Field order is what decides whether a typed
 * date is read correctly. The separator is presentational, and each of the three
 * supported layouts pins its own.
 *
 * @see {@link resolveDateInputFormat} for the prop-resolution wrapper.
 * @internal
 */
export function localeDateInputFormat(locale?: string): DateInputFormat {
	return getOrCompute(layoutByLocale, resolveLocale(locale), (tag) => {
		const parts = new DateFormatter(tag, {
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
		}).formatToParts(ORDER_REFERENCE)

		// Which field leads settles it: the three supported layouts are year-, day-,
		// and month-first, so nothing after the first field discriminates.
		const first = parts.find(
			(part) => part.type === 'year' || part.type === 'month' || part.type === 'day',
		)?.type

		if (first === 'year') return 'YYYY-MM-DD'

		return first === 'day' ? 'DD/MM/YYYY' : 'MM/DD/YYYY'
	})
}

/** Running mask state: closed segments and the segment being typed. @internal */
type MaskState = {
	done: string[]
	current: string
}

/**
 * Carries over a capped segment (month/day). A leading digit too large to start
 * it, or a second digit that overflows the cap, zero-pads and closes it.
 *
 * @returns The loop action, or `null` when no cap rule applies.
 * @internal
 */
function applyCapRule(
	pending: string,
	digit: number,
	cap: number,
	segmentLength: number,
	state: MaskState,
): 'stop' | 'retry' | null {
	if (state.current.length === 0 && digit * 10 > cap) {
		state.done.push(`0${pending}`)

		state.current = ''

		return 'stop'
	}

	if (state.current.length === 1 && Number(state.current + pending) > cap) {
		state.done.push(state.current.padStart(segmentLength, '0'))

		state.current = ''

		return 'retry'
	}

	// No month or day starts with 00; drop the second zero.
	if (state.current === '0' && digit === 0) return 'stop'

	return null
}

/**
 * Applies one character to the current segment.
 *
 * @returns `'retry'` to re-run the same character against the next segment (a
 * cap carry), `'stop'` to end this character, `'consumed'` once it fills the
 * segment.
 * @internal
 */
function consumeMaskChar(
	pending: string,
	segment: Segment,
	state: MaskState,
): 'stop' | 'retry' | 'consumed' {
	if (!/\d/.test(pending)) {
		// A separator zero-pads and closes a short month or day; it does nothing
		// on an empty, zero-only, or year segment.
		if (state.current.length > 0 && Number(state.current) > 0 && segment.part !== 'year') {
			state.done.push(state.current.padStart(segment.length, '0'))

			state.current = ''
		}

		return 'stop'
	}

	const digit = Number(pending)

	if (segment.cap !== undefined) {
		const capResult = applyCapRule(pending, digit, segment.cap, segment.length, state)

		if (capResult) return capResult
	}

	state.current += pending

	if (state.current.length === segment.length) {
		state.done.push(state.current)

		state.current = ''
	}

	return 'consumed'
}

/**
 * Joins the masked segments, appending a trailing separator to seat the caret
 * for the next one when a segment was just closed.
 *
 * @internal
 */
function joinMaskedSegments(state: MaskState, separator: string, segmentCount: number): string {
	const { done, current } = state

	if (current) return done.length > 0 ? `${done.join(separator)}${separator}${current}` : current

	if (done.length === 0) return ''

	return done.length === segmentCount ? done.join(separator) : `${done.join(separator)}${separator}`
}

/**
 * Masks raw text into the format's `MM`/`DD`/`YYYY` segments. Digits fill the
 * current segment. A digit that would push a capped segment past its cap
 * zero-pads it and starts the next (`13` → `01/3`). An unseparated run like
 * `152026` lands as `01/05/2026`. A typed separator zero-pads and closes a
 * short month or day (`1/` → `01/`), and a completed segment appends the
 * canonical separator for the next. A full ISO date that starts at the first
 * segment goes in by part and not by position (`2026-01-05` → `01/05/2026`).
 *
 * @param from - The index of the segment that the text starts in.
 * @internal
 */
export function maskDateText(raw: string, format: DateInputFormat, from = 0): string {
	const { separator, segments: all } = layouts[format]

	const iso = from === 0 ? ISO_DATE.exec(raw)?.groups : undefined

	if (iso) return all.map(({ part }) => iso[part]).join(separator)

	const segments = all.slice(from)

	const state: MaskState = { done: [], current: '' }

	for (const char of raw) {
		// A digit the capped segment cannot take re-enters the loop against the
		// next segment.
		let pending: string | null = char

		while (pending !== null && state.done.length < segments.length) {
			const segment = segments[state.done.length]

			if (!segment) break

			const result = consumeMaskChar(pending, segment, state)

			if (result === 'stop') break

			if (result === 'retry') continue

			pending = null
		}
	}

	return joinMaskedSegments(state, separator, segments.length)
}

/** One edit of the masked text. @internal */
type DateTextEdit = {
	/** The text before the edit. */
	held: string
	/** The text after the edit, with ASCII digits. */
	raw: string
	/** The caret offset in `raw`. */
	cursor: number
	/** Whether a forward delete, such as the Delete key, made the edit. */
	forward: boolean
}

/**
 * Applies one edit to the masked text, and gives the text and its caret.
 *
 * At the end of the text, the mask takes the segment that the edit is in.
 * Before the end, each separator keeps its place, and a removed one goes back at
 * the caret. A short or an empty segment stays open there, and a full one drops
 * the digits past its length. Thus an edit of the month changes no digit of the
 * day or the year. A separator typed after a digit of a segment steps to the next
 * segment. A paste there fills the segments that it replaces, from the first, and
 * drops the rest.
 *
 * @see {@link padDateText} for the close of a short segment.
 * @internal
 */
export function editDateText(
	{ held, raw, cursor, forward }: DateTextEdit,
	format: DateInputFormat,
): { text: string; caret: number } {
	const { separator, segments } = layouts[format]

	// The mask adds a deleted trailing separator again. So a backward delete takes
	// the digit before it too, and a forward delete steps past it.
	if (cursor === raw.length && raw + separator === held) {
		return forward
			? { text: held, caret: held.length }
			: { text: raw.slice(0, -1), caret: raw.length - 1 }
	}

	const separators = (text: string) => text.split(separator).length - 1

	const fit = (text: string) =>
		text
			.split(separator)
			.map((piece, index) => piece.replace(/\D/g, '').slice(0, segments[index]?.length))
			.join(separator)

	// Masks the text up to the caret, from the segment that the edit starts in.
	const maskEnd = (text: string) => {
		let head = held

		while (!text.startsWith(head)) head = head.slice(0, -1)

		head = head.slice(0, head.lastIndexOf(separator) + 1)

		return head + maskDateText(text.slice(head.length), format, separators(head))
	}

	if (cursor >= raw.length) {
		const text = maskEnd(raw)

		return { text, caret: text.length }
	}

	const after = raw.slice(cursor)

	const typed = raw.slice(0, cursor)

	// One separator more than the text can hold is a step, not text.
	const steps = typed.endsWith(separator) && separators(raw) > separators(held)

	let before = steps ? typed.slice(0, -1) : typed

	// The text after the caret keeps its segments, so the text before it has the
	// segments up to this one.
	const last = separators(held) - separators(after)

	// A paste over several segments fills them from the first, and the rest drops.
	const deleted = separators(before) < last && held.startsWith(before)

	if (separators(before) !== last && !deleted) {
		before = maskEnd(before)
			.split(separator)
			.slice(0, last + 1)
			.join(separator)
	}

	const text = fit(before + separator.repeat(last - separators(before)) + after)

	const caret = fit(before).length

	// At the start of a segment, the separator of the segment before is there.
	const past = steps && before !== '' && !before.endsWith(separator)

	if (past || (forward && text === held)) {
		return { text, caret: text.indexOf(separator, caret) + 1 || caret }
	}

	return { text, caret }
}

/**
 * Zero-pads a one-digit month and day of a text that has each segment, as the
 * close of the entry does. Other text stays the same.
 *
 * @internal
 */
export function padDateText(text: string, format: DateInputFormat): string {
	const { separator, segments } = layouts[format]

	const pieces = text.split(separator)

	if (pieces.length !== segments.length) return text

	return pieces
		.map((piece, index) =>
			segments[index]?.part !== 'year' && /^[1-9]$/.test(piece) ? `0${piece}` : piece,
		)
		.join(separator)
}

/** Formats a Date as the canonical zero-padded text for the format. @internal */
export function formatDateValue(date: Date, format: DateInputFormat): string {
	const { separator, segments } = layouts[format]

	const parts: Record<DatePart, string> = {
		month: String(date.getMonth() + 1).padStart(2, '0'),
		day: String(date.getDate()).padStart(2, '0'),
		year: String(date.getFullYear()).padStart(4, '0'),
	}

	return segments.map((segment) => parts[segment.part]).join(separator)
}

/**
 * Parses masked text back to a Date at local midnight. Returns `undefined`
 * unless every segment is complete and the result is a real calendar date
 * (`02/31/2025` fails, as does year `0000`).
 *
 * @internal
 */
export function parseDateText(text: string, format: DateInputFormat): Date | undefined {
	const { separator, segments } = layouts[format]

	const pieces = text.split(separator)

	if (pieces.length !== segments.length) return undefined

	const values: Partial<Record<DatePart, number>> = {}

	for (const [index, segment] of segments.entries()) {
		const piece = pieces[index]

		if (piece === undefined || piece.length !== segment.length) return undefined

		values[segment.part] = Number(piece)
	}

	const { month, day, year } = values

	if (month === undefined || day === undefined || year === undefined) return undefined

	// A `CalendarDate` holds an impossible day, month, or year at the nearest real
	// one, so a held field marks a text that is not a real date.
	const parsed = new CalendarDate(year, month, day)

	if (parsed.year !== year || parsed.month !== month || parsed.day !== day) return undefined

	return fromCalendarDate(parsed)
}

/**
 * Bound-specific message for a complete date that parses but falls outside
 * `min`/`max`, in the field's format and the language of `intl`. Returns
 * `undefined` when neither bound is set (no range to report).
 *
 * @internal
 */
export function outOfRangeMessage(
	intl: IntlShape,
	format: DateInputFormat,
	min?: Date,
	max?: Date,
): string | undefined {
	if (min && max)
		return intl.formatMessage(dateInputMessages.between, {
			min: formatDateValue(min, format),
			max: formatDateValue(max, format),
		})

	if (min)
		return intl.formatMessage(dateInputMessages.onOrAfter, { min: formatDateValue(min, format) })

	if (max)
		return intl.formatMessage(dateInputMessages.onOrBefore, { max: formatDateValue(max, format) })

	return undefined
}
