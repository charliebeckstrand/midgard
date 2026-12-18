import { inLocale } from '../../primitives/intl/intl-language'
import type { CurrencyText } from '../../server/currency-text'
import { digitsOnly } from '../../utilities/digits-only'
import { getOrCompute } from '../../utilities/get-or-compute'

export function escapeRegExp(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The parts of a currency format that the field reads from `Intl`. */
export type CurrencyParts = {
	/** The currency symbol, such as `$` or `US$`. */
	symbol: string
	/** Whether the locale writes the symbol before the number. */
	symbolIsPrefix: boolean
	group: string
	decimal: string
}

/**
 * Reads the symbol of a currency, its slot, and the separators of a locale
 * from the currency style of `Intl`.
 *
 * @param currency - The ISO 4217 code.
 * @param locale - The BCP 47 tag. `undefined` reads the default of the runtime.
 */
export function currencyParts(currency: string, locale: string | undefined): CurrencyParts {
	// `numberingSystem: 'latn'` pins ASCII digits; the editing parser only
	// recognizes 0-9. The sample keeps one fraction digit: a format with no
	// fraction digits (JPY, `precision` 0) writes no decimal part. The fallback
	// "." is the group of some locales (de-DE), and the editor then reads a
	// group as the decimal. A large sample forces the group and the decimal
	// parts into the output. formatToParts(0) writes neither part. Then a
	// locale with a decimal comma (de-DE) gets the en-US fallbacks, and
	// parseEditing removes the decimal comma as a group.
	const parts = new Intl.NumberFormat(locale, {
		style: 'currency',
		currency,
		numberingSystem: 'latn',
		useGrouping: true,
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	}).formatToParts(1234567.8)

	const currencyIndex = parts.findIndex((part) => part.type === 'currency')

	const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.'

	return {
		symbol: parts[currencyIndex]?.value ?? '',
		symbolIsPrefix: currencyIndex < parts.findIndex((part) => part.type === 'integer'),
		// If a locale writes no group part, never fall back to the decimal
		// char: parseEditing strips group chars before decimal substitution.
		group: parts.find((part) => part.type === 'group')?.value ?? (decimal === ',' ? '.' : ','),
		decimal,
	}
}

/**
 * The `currencyText` of a field when it is for the currency and the locale of
 * the field. A tag or a code in another case is the same, so `en-us` and
 * `eur` match `en-US` and `EUR`. A field with no locale reads the default of
 * the runtime, which the server cannot know, so it matches no text.
 *
 * @param text - The `currencyText` of the field.
 * @param currency - The resolved currency of the field.
 * @param locale - The resolved locale of the field.
 */
export function serverCurrencyText(
	text: CurrencyText | undefined,
	currency: string,
	locale: string | undefined,
): CurrencyText | undefined {
	if (text === undefined) return undefined

	return text.currency === currency.toUpperCase() && inLocale(text, locale) ? text : undefined
}

// Editing regexes cache by separator (separators vary by locale).
// String.replace resets lastIndex after each call; shared global regexes stay safe.
function memoRe(source: (key: string) => string): (key: string) => RegExp {
	const cache = new Map<string, RegExp>()

	return (key) => getOrCompute(cache, key, () => new RegExp(source(key), 'g'))
}

const separatorRe = memoRe(escapeRegExp)

const disallowedRe = memoRe((decimal) => `[^\\d\\-${escapeRegExp(decimal)}]`)

// The currency style writes the minus sign U+2212 in some locales (sv-SE,
// fi-FI, nb-NO). `formatEditing` reads it as "-", so the caret counts it too.
const MINUS_SIGN = '\u2212'

const MINUS_SIGNS = /\u2212/g

// A decimal keypad follows the region of the device, not the locale of the
// field. Thus it can offer only the other mark: "," in an en-US field, or "."
// in a de-DE field.
function getOtherMark(decimal: string) {
	if (decimal === '.') return ','

	if (decimal === ',') return '.'

	return undefined
}

// The format writes the last group mark of each locale before three digits,
// and a digit typed at the end then gives four. When the other mark is also
// the locale group, three digits or more after it can come from the format.
// Thus that mark is a group mark before three digits or more, at any
// `maxFractionDigits`.
const GROUP_FRACTION_LIMIT = 2

// Gives the index of the other mark that the text keeps as its decimal, else
// -1. Only the mark at `typedMark`, which the user typed, can be the decimal.
// It is the decimal only when the text holds no locale decimal, it is the last
// mark, and 1 to `maxFractionDigits` digits follow it. Else it is a group
// mark. With no digit after it, the text keeps the mark, so a later digit can
// decide it. The value is then the same as for a group mark.
function otherDecimalIndex(
	text: string,
	typedMark: number,
	group: string | undefined,
	decimal: string,
	maxFractionDigits: number,
) {
	const other = getOtherMark(decimal)

	if (other === undefined || typedMark < 0 || maxFractionDigits === 0) return -1

	if (text.includes(decimal) || text.lastIndexOf(other) !== typedMark) return -1

	const tail = text.slice(typedMark + other.length)

	if (group !== undefined && group !== other && tail.includes(group)) return -1

	const limit =
		group === other ? Math.min(maxFractionDigits, GROUP_FRACTION_LIMIT) : maxFractionDigits

	return digitsOnly(tail).length <= limit ? typedMark : -1
}

// Gives the index of the decimal in a text that the field wrote, else -1. In
// that text, the last other mark is the typed mark when it can be the decimal.
// The format writes the other mark as a group only before three digits, and
// `GROUP_FRACTION_LIMIT` then makes a group of it. The display writes the
// locale decimal, or no decimal at `maxFractionDigits` 0.
function fieldDecimalIndex(
	text: string,
	group: string | undefined,
	decimal: string,
	maxFractionDigits: number,
) {
	const other = getOtherMark(decimal)

	if (other === undefined) return -1

	return otherDecimalIndex(text, text.lastIndexOf(other), group, decimal, maxFractionDigits)
}

// Gives the index in `text` of the other mark that the user typed when it is
// the decimal, else -1. `prev` is the text before the edit, which the field
// wrote. Its typed mark stays typed unless the edit removes it. A mark that the
// edit inserts is typed, and a paste counts. Thus a group mark that the field
// wrote does not become typed after a deletion or a regroup.
function decimalIndexAfterEdit(
	text: string,
	prev: string,
	group: string | undefined,
	decimal: string,
	maxFractionDigits: number,
) {
	const other = getOtherMark(decimal)

	if (other === undefined) return -1

	const shorter = Math.min(text.length, prev.length)

	let start = 0

	while (start < shorter && text[start] === prev[start]) start++

	let end = 0

	while (end < shorter - start && text[text.length - 1 - end] === prev[prev.length - 1 - end]) {
		end++
	}

	const kept = fieldDecimalIndex(prev, group, decimal, maxFractionDigits)

	let typed = -1

	if (kept >= 0 && kept < start) typed = kept
	else if (kept >= 0 && kept >= prev.length - end) typed = kept + text.length - prev.length

	const inserted = text.slice(start, text.length - end).lastIndexOf(other)

	const typedMark = inserted < 0 ? typed : Math.max(typed, start + inserted)

	return otherDecimalIndex(text, typedMark, group, decimal, maxFractionDigits)
}

// Puts the locale decimal in place of the other mark at `index`, so that the
// text splits at the locale decimal.
function withDecimalAt(text: string, index: number, decimal: string) {
	return index < 0 ? text : text.slice(0, index) + decimal + text.slice(index + 1)
}

/**
 * Whether the text of a field keeps a minus sign. A field with a `min` below
 * zero keeps it. A field with a `min` of zero or more removes a typed sign, so
 * its text holds a sign only from an amount from outside, such as a
 * `defaultValue` of -25. That sign stays while the user edits, and the commit
 * then clamps the amount to `min`.
 *
 * @param min - The `min` of the field.
 * @param prev - The text before the edit.
 */
export function keepsMinusSign(min: number, prev: string) {
	return min < 0 || prev.includes('-') || prev.includes(MINUS_SIGN)
}

// `formatEditing` keeps a sign only at the start of a signed field, so the
// caret counts a sign only there. It keeps the other mark only where the typed
// mark is the decimal, so the caret counts the other mark only there. `prev`
// is the text before the edit.
export function isMeaningful(
	char: string,
	index: number,
	text: string,
	group: string,
	decimal: string,
	maxFractionDigits: number,
	prev: string,
	signed = true,
) {
	if (char === '-' || char === MINUS_SIGN) return signed && index === 0

	if ((char >= '0' && char <= '9') || char === decimal) return true

	return index === decimalIndexAfterEdit(text, prev, group, decimal, maxFractionDigits)
}

// Collapses every decimal separator after the first, keeping a single split
// point between the integer and fraction segments.
function collapseExtraDecimals(value: string, decimal: string) {
	const firstDecimal = value.indexOf(decimal)

	if (firstDecimal < 0) return value

	const split = firstDecimal + decimal.length

	return value.slice(0, split) + value.slice(split).replace(separatorRe(decimal), '')
}

const groupings = new Map<
	string | undefined,
	{ format: Intl.NumberFormat; group: string | undefined }
>()

// The editing text groups with the currency style, as the display and
// `parseEditing` do (de-AT "." in place of U+00A0). The code XXX means "no
// currency", so the format writes the currency separators of the locale.
// `numberingSystem: 'latn'` keeps grouped output in ASCII digits so the
// editing parser (which only recognizes 0-9) and the caret restore stay
// aligned in non-latn-default locales (ar-EG, fa-IR, ne-NP, bn-IN). `group` is
// the group mark that the format writes.
function grouping(locale: string | undefined) {
	return getOrCompute(groupings, locale, () => {
		const format = new Intl.NumberFormat(locale, {
			style: 'currency',
			currency: 'XXX',
			numberingSystem: 'latn',
			useGrouping: true,
			minimumFractionDigits: 0,
			maximumFractionDigits: 0,
		})

		return {
			format,
			group: format.formatToParts(1000n).find((part) => part.type === 'group')?.value,
		}
	})
}

// Strips redundant leading zeros and applies locale digit grouping. An empty
// integer part renders as '0' only when a fraction follows, else stays empty.
// `disallowedRe` leaves only ASCII digits here, so `BigInt` cannot throw. It
// groups every digit as typed: a `Number` loses digits past 2^53.
function groupIntegerPart(integerPart: string, hasFraction: boolean, locale: string | undefined) {
	const trimmed = integerPart.replace(/^0+(?=\d)/, '')

	if (trimmed === '') return hasFraction ? '0' : ''

	return grouping(locale)
		.format.formatToParts(BigInt(trimmed))
		.filter((part) => part.type === 'integer' || part.type === 'group')
		.map((part) => part.value)
		.join('')
}

// `prev` is the text before the edit, which the field wrote. The format
// compares `raw` with it to find the other mark that the user typed. A field
// that is not `signed` removes each sign.
export function formatEditing(
	raw: string,
	locale: string | undefined,
	decimal: string,
	maxFractionDigits: number,
	prev: string,
	signed = true,
) {
	// The display can hold the locale minus sign U+2212. It becomes "-" before
	// the filter, which keeps only the ASCII sign.
	const ascii = raw.replace(MINUS_SIGNS, '-')

	// The minus sign and "-" have the same length, so the index holds in `ascii`.
	const otherIndex = decimalIndexAfterEdit(
		raw,
		prev,
		grouping(locale).group,
		decimal,
		maxFractionDigits,
	)

	// The text splits at the other mark when it is the decimal, and the result
	// keeps the typed mark. A later digit can then make it a group mark.
	const mark = otherIndex < 0 ? decimal : ascii.charAt(otherIndex)

	const withoutDisallowed = withDecimalAt(ascii, otherIndex, decimal).replace(
		disallowedRe(decimal),
		'',
	)

	const negative = signed && withoutDisallowed.startsWith('-')

	const cleaned = collapseExtraDecimals(withoutDisallowed.replace(/-/g, ''), decimal)

	const [integerPart = '', fractionPart] = cleaned.split(decimal)

	let result =
		(negative ? '-' : '') + groupIntegerPart(integerPart, fractionPart !== undefined, locale)

	if (fractionPart !== undefined && maxFractionDigits > 0) {
		result += mark + fractionPart.slice(0, maxFractionDigits)
	}

	return result
}

// Reads a text that `formatEditing` wrote. In that text, the other mark is
// the decimal only where the user typed it.
export function parseEditing(
	text: string,
	group: string,
	decimal: string,
	maxFractionDigits: number,
) {
	const other = getOtherMark(decimal)

	const marked = withDecimalAt(
		text,
		fieldDecimalIndex(text, group, decimal, maxFractionDigits),
		decimal,
	)

	let withoutGroups = marked.replace(separatorRe(group), '')

	// Each other mark that is not the decimal is a group mark.
	if (other !== undefined) withoutGroups = withoutGroups.replace(separatorRe(other), '')

	const normalized = withoutGroups.replace(decimal, '.')

	if (normalized === '' || normalized === '-' || normalized === '.' || normalized === '-.') {
		return undefined
	}

	const parsed = Number(normalized)

	if (Number.isNaN(parsed)) return undefined

	// "-0" gives -0, and Intl writes its sign ("-0.00"). Zero has no sign, so
	// the value is 0.
	return parsed === 0 ? 0 : parsed
}
