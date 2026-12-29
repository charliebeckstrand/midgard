/** A code of 8, 12, or 13 digits: EAN-8, UPC-A, or EAN-13. */
const BARCODE = /^(?:\d{8}|\d{12,13})$/

/** The digits of `text` when it is a barcode, with or without spaces and hyphens, else `null`. */
export function readBarcode(text: string): string | null {
	const digits = text.replace(/[\s-]/g, '')

	return BARCODE.test(digits) ? digits : null
}
