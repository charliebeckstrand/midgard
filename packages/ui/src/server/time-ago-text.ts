import { formatTimeAgo, sizerAges } from '../components/time-ago/time-ago-units'
import { CATALOG_LOCALES, canonicalLocale } from '../primitives/intl/intl-language'

/**
 * An instant, the relative text that a server wrote for it, its locale, and
 * the texts that hold the width of that text. Give it to `TimeAgo` as its
 * `value`. While it is in the locale of the `TimeAgo`, the first paint shows
 * the text of the server.
 *
 * @see {@link formatTimeAgoText}
 */
export type TimeAgoText = {
	/** The instant, as an ISO string. */
	at: string
	/** The canonical BCP 47 tag of the text. */
	locale: string
	/** The text at the clock of the server, such as `5 minutes ago`. */
	text: string
	/**
	 * One text of each width that the unit of the age and the next unit in the
	 * direction of time can write. `TimeAgo` stacks them under its text and
	 * shows none, so its width is the widest of them.
	 */
	sizer: string[]
}

/** Options of {@link formatTimeAgoText}. */
type TimeAgoTextOptions = {
	/**
	 * The clock of the server.
	 * @defaultValue The time of the call.
	 */
	now?: Date | number
	/**
	 * The locale of the text. Give the locale that the `TimeAgo` reads: its
	 * `locale`, or the locale of its `LocaleProvider`.
	 * @defaultValue The source locale of the catalogs of ui.
	 */
	locale?: string
	/**
	 * The `formatValue` of the `TimeAgo`. The server also calls it for the ages
	 * of the sizer, with `now` and `then` that differ by the age, so it must
	 * write its text from `diffMs` alone.
	 */
	formatValue?: (diffMs: number, now: Date, then: Date) => string
}

/**
 * The width class of a text: the text with each digit as `0`. `TimeAgo` paints
 * its digits with tabular figures, so two texts of one class have one width.
 */
function widthClass(text: string): string {
	return text.replace(/\p{Nd}/gu, '0')
}

/**
 * Writes the relative text of an instant on the server, with the texts that
 * hold its width, so that the first paint of a `TimeAgo` shows the text and
 * its width does not change at hydration.
 *
 * The clock of the reader is later than the clock of the server, so the
 * browser writes the text again after the mount. That text can have another
 * count, or the next unit, and so another width. The sizer holds one text of
 * each width class of the unit of the age and of the next unit. The width of
 * the `TimeAgo` is the widest of them. A width class is a text with each digit
 * as `0`. Thus one class holds the counts with the same number of digits and
 * the same plural form. A page that a reader opens long after the server wrote
 * it, such as a page from a cache, can show an age past the next unit, and its
 * width can then grow at the mount.
 *
 * @param value - The instant: a `Date`, an ISO string, or a timestamp in milliseconds.
 * @returns The {@link TimeAgoText}, or `null` when the instant does not parse.
 * @example
 * ```ts
 * formatTimeAgoText(comment.created_at, { locale: 'en-US' })
 * ```
 */
export function formatTimeAgoText(
	value: Date | string | number,
	{ now = Date.now(), locale = CATALOG_LOCALES[0], formatValue }: TimeAgoTextOptions = {},
): TimeAgoText | null {
	const then = new Date(value)

	if (Number.isNaN(then.getTime())) return null

	const clock = new Date(now)

	const write = (diffMs: number) =>
		formatValue
			? formatValue(diffMs, clock, new Date(clock.getTime() + diffMs))
			: formatTimeAgo(locale, diffMs)

	const diffMs = then.getTime() - clock.getTime()

	const text = write(diffMs)

	const sizer = new Map<string, string>()

	for (const candidate of [text, ...sizerAges(diffMs).map(write)]) {
		const key = widthClass(candidate)

		if (!sizer.has(key)) sizer.set(key, candidate)
	}

	return {
		at: then.toISOString(),
		locale: canonicalLocale(locale),
		text,
		sizer: [...sizer.values()],
	}
}
