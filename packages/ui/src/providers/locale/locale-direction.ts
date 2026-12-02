import type { TextDirection } from '../../primitives/direction/context'

/**
 * The scripts that are written right to left, by their ISO 15924 code. The
 * list holds the scripts of the living languages that CLDR knows.
 */
const RTL_SCRIPTS = new Set([
	'Adlm',
	'Arab',
	'Hebr',
	'Mand',
	'Mend',
	'Nkoo',
	'Rohg',
	'Samr',
	'Syrc',
	'Thaa',
	'Yezi',
])

/**
 * The text direction of `locale`, from the script of the locale. A tag with no
 * script takes the likely script of its language, so `ar` and `he` are right
 * to left, and `pa-Arab` is right to left although `pa` is not. A tag that is
 * not valid is left to right.
 *
 * The result comes from the tag alone, so the server and the browser agree.
 *
 * @internal
 */
export function localeDirection(locale: string): TextDirection {
	try {
		const { script } = new Intl.Locale(locale).maximize()

		return script && RTL_SCRIPTS.has(script) ? 'rtl' : 'ltr'
	} catch {
		return 'ltr'
	}
}
