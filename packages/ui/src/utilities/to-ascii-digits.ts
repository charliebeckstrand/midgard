import { isDecimalDigit } from './caret'

/** The last code point of the Basic Multilingual Plane. */
const BMP_END = 0xffff

/**
 * Changes each decimal digit in the Basic Multilingual Plane, such as an
 * Arabic-Indic or a fullwidth digit, to its ASCII digit. Each such digit is one
 * UTF-16 code unit, as is its ASCII digit. Thus the length of the text does not
 * change, and a caret offset into the text stays correct.
 *
 * A digit outside the plane, such as a mathematical or an Adlam digit, stays
 * as it is. The caret of a formatted input reads one UTF-16 code unit and
 * cannot count such a digit, so a format that keeps only ASCII digits removes
 * it.
 *
 * Unicode puts the digits 0 to 9 of each set in ten consecutive code points.
 * Thus the value of a digit is its distance from the start of its run of
 * digits. Each run in the plane holds one set. The modulo 10 is only a guard
 * for a later Unicode version.
 */
export function toAsciiDigits(text: string): string {
	return text.replace(/\p{Nd}/gu, (digit) => {
		const code = digit.codePointAt(0) ?? 0

		// An ASCII digit is the only decimal digit at or below "9".
		if (code <= 0x39 || code > BMP_END) return digit

		let start = code

		while (start > 0 && isDecimalDigit(String.fromCodePoint(start - 1))) start--

		return String((code - start) % 10)
	})
}
