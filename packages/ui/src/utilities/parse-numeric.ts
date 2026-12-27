/**
 * The shape of one number as data usually writes it. A sign and a currency
 * symbol can lead, and a currency symbol or a percent can trail. The digits are
 * plain, or they are in real groups:
 *
 * - Groups of three, all with the same separator (`1,234,567`, `1 234`, `1_000`).
 * - Indian groups, with commas only (`1,23,456`).
 *
 * A line break or a tab separates two values, so only a space (`Zs`, the
 * no-break spaces included) can separate groups.
 *
 * A grouped number does not start with 0, so the list `0,100` is no number.
 * Each run of white space follows a character that must match, so a long run
 * cannot backtrack. The anchor rejects a text such as `LAX` at its first
 * character.
 *
 * @internal
 */
const NUMBER_SHAPE =
	/^(?:[$£€¥₹]\s*)?(?:[+-]\s*)?(?:[$£€¥₹]\s*)?(?:(?:\d+|[1-9]\d{0,2}([,_\p{Zs}])\d{3}(?:\1\d{3})*|[1-9]\d?(?:,\d{2})+,\d{3})(?:\.\d*)?|\.\d+)\s*[$£€¥₹%]?$/u

/** What a {@link NUMBER_SHAPE} holds that `Number` does not read. @internal */
const NUMERIC_NOISE = /[$£€¥₹%,_\s]/g

/**
 * Parses a data cell to a number when it reads as one, else `null`. This is
 * the one numeric rule for data cells. The grid sorts, filters, facets,
 * aggregates, and pastes by it. The pivot table, the query evaluator, the
 * charts, and the map read their values through it too. A value that sorts as
 * a number therefore counts as a number everywhere.
 *
 * It accepts finite numbers, and numeric strings dressed as data usually is:
 *
 * - Digit groups (`1,234`, `1 234`, `1_000`, and the Indian `1,23,456`).
 * - A currency symbol (`$1,234.50`, `€90`).
 * - A trailing percent (`45%`).
 * - Accounting-style negatives (`(1,234)` → `-1234`).
 *
 * It only strips currency *symbols*, never letters, and it only strips the
 * separators of real digit groups. Ambiguous strings (`Item 10`, `USD 90`,
 * `2024-01-05`, `555-1234`, `555 1234`, `1,2,3`, `1,5`) therefore return `null`.
 * A numeric string past `Number.MAX_SAFE_INTEGER`, such as a long ID, also
 * returns `null`, because two such strings can parse to the same number. A blank
 * cell (`null`, `undefined`, `''`, whitespace), a boolean, and a non-finite
 * number return `null` too. A bare `Number()` reads most blanks as a finite `0`,
 * which buckets, plots, or sums a cell with no value as a real zero.
 *
 * @remarks Assumes the US/UK convention (comma thousands, dot decimal). A
 * European `1.234,56` returns `null`, and `1.234` is a decimal.
 */
export function parseNumeric(value: unknown): number | null {
	if (typeof value === 'number') return Number.isFinite(value) ? value : null

	if (typeof value !== 'string') return null

	const trimmed = value.trim()

	// Accounting negative: a fully parenthesized amount is negative.
	const negative = trimmed.startsWith('(') && trimmed.endsWith(')')

	const body = negative ? trimmed.slice(1, -1).trim() : trimmed

	if (!NUMBER_SHAPE.test(body)) return null

	const parsed = Number(body.replace(NUMERIC_NOISE, ''))

	if (Math.abs(parsed) > Number.MAX_SAFE_INTEGER) return null

	return negative ? -parsed : parsed
}

/** A number in the exponent form, as `String` writes a very small or a very large number. @internal */
const EXPONENT_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)e[+-]?\d+$/i

/**
 * The number of a text that stands for a number value, such as a paste into a
 * number cell or a member of a number set, else `null`. It reads the text as
 * {@link parseNumeric} does, in the exponent form, or as `String` writes a
 * number. A text that is equal to the `String` of its number loses nothing, also
 * past `Number.MAX_SAFE_INTEGER`.
 *
 * @internal
 */
export function parseNumberText(text: string): number | null {
	const number = Number(text)

	const exact = EXPONENT_NUMBER.test(text) || String(number) === text

	return parseNumeric(exact ? number : text)
}

/**
 * `value` when it is a finite number, else `undefined`. A `NaN` or an
 * infinite value, such as a `parseFloat('')` from an input, thus reads as no
 * value.
 *
 * @internal
 */
export function finiteOrUndefined(value: number | undefined): number | undefined {
	return Number.isFinite(value) ? value : undefined
}
