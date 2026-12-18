'use client'

import type { ChangeEvent, Ref } from 'react'
import { countMeaningful, cursorForCount, cursorPastSeparators } from '../utilities/caret'
import { toAsciiDigits } from '../utilities/to-ascii-digits'
import { usePendingCaret } from './use-pending-caret'

/**
 * Options for {@link useFormattedInput}: the `format` pass, the
 * meaningful-character test, the caret rule at the end of the text (`atEnd`),
 * and the ref to compose.
 *
 * @internal
 */
export type FormattedInputOptions = {
	/**
	 * Reformats raw text on every change. The raw text has ASCII digits: the
	 * hook first changes each decimal digit in the Basic Multilingual Plane, such
	 * as `٤` or `４`, to its ASCII digit.
	 */
	format: (raw: string) => string
	/**
	 * Predicate identifying characters preserved across `format`. Keeps the
	 * caret aligned with the typed character when format inserts or removes
	 * separators. It gets the character, its index, and the text. Thus a format
	 * that keeps a character only at one position, such as a leading sign, can
	 * count that character only there. The hook calls it on the raw text to
	 * count, and then on the formatted text to put the caret. Thus a test of a
	 * position must hold for both texts.
	 * @defaultValue a predicate matching ASCII alphanumerics and `+`.
	 */
	meaningful?: (char: string, index: number, text: string) => boolean
	/**
	 * What a keystroke at the end of the text does with the caret.
	 *
	 * A padding formatter breaks the `meaningful` contract. CurrencyInput pads
	 * `.` to `0.`, and DateInput pads `1/` to `01/`. Each pad inserts a
	 * meaningful character, and the restore then pins the caret one place short.
	 * With `'jump'`, a keystroke at the end queues no restore, and the value swap
	 * puts the caret at the end. Masks must keep `'restore'`, because a caret
	 * before trailing separators is what makes backspace work.
	 *
	 * @defaultValue 'restore'
	 */
	atEnd?: 'jump' | 'restore'
	/** External ref to compose with the engine's internal input ref. */
	ref?: Ref<HTMLInputElement>
}

/** True when the change comes from a forward delete, such as the Delete key. */
function isForwardDelete(event: ChangeEvent<HTMLInputElement>) {
	const native = event.nativeEvent as Partial<InputEvent>

	return native.inputType === 'deleteContentForward'
}

/**
 * True when the format put a separator at the caret that the raw text does not
 * have there: the character after the caret is meaningful in `raw`, and a
 * separator in `formatted`. A delete of a digit before a separator leaves the
 * separator in `raw` too, so it gives false.
 */
function hasSeparatorPutBack(
	raw: string,
	cursor: number,
	formatted: string,
	cursorAfter: number,
	meaningful: NonNullable<FormattedInputOptions['meaningful']>,
) {
	if (cursorAfter >= formatted.length || cursor >= raw.length) return false

	return (
		meaningful(raw.charAt(cursor), cursor, raw) &&
		!meaningful(formatted.charAt(cursorAfter), cursorAfter, formatted)
	)
}

const defaultMeaningful = (char: string) => /[A-Za-z0-9+]/.test(char)

/**
 * Caret-preserving reformat engine for formatted text inputs: the stateless
 * core under `useMaskInput`, `CurrencyInput` and `DateInput`. `reformat` changes
 * the digits of a change event's text to ASCII, applies `format`, and queues a
 * caret restore, via the returned `ref`.
 * That restore keeps the cursor on the typed character when formatting inserts
 * separators. The caller owns the state the formatted text commits to.
 *
 * @returns `{ ref, reformat }`. Spread `ref` onto the input. Call
 * `reformat(e)` in `onChange` to get the formatted string to commit. That call
 * also queues the caret restore, as a side effect.
 *
 * @internal
 */
export function useFormattedInput({
	format,
	meaningful = defaultMeaningful,
	atEnd = 'restore',
	ref: externalRef,
}: FormattedInputOptions) {
	const { ref, setCaret } = usePendingCaret(externalRef)

	const reformat = (event: ChangeEvent<HTMLInputElement>) => {
		// An Arabic-Indic or a fullwidth keyboard types its own digits. The fold
		// keeps the length of the text, so the caret offset stays correct.
		const raw = toAsciiDigits(event.target.value)

		const cursor = event.target.selectionStart ?? raw.length

		if (atEnd === 'jump' && cursor >= raw.length) return format(raw)

		const meaningfulBefore = countMeaningful(raw, cursor, meaningful)

		const formatted = format(raw)

		const cursorAfter = cursorForCount(formatted, meaningfulBefore, meaningful)

		// A format puts back a separator that a forward delete removed, and the
		// count keeps the caret before it. Then each next Delete removes the same
		// separator again. So the caret goes past the separator, as a backspace
		// after one moves the caret before it (WCAG 2.1.1). A delete of a digit
		// keeps the caret where it is.
		const stepPast =
			isForwardDelete(event) && hasSeparatorPutBack(raw, cursor, formatted, cursorAfter, meaningful)

		setCaret(stepPast ? cursorPastSeparators(formatted, cursorAfter, meaningful) : cursorAfter)

		return formatted
	}

	return { ref, reformat }
}
