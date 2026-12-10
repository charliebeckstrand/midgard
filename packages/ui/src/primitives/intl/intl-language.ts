import { languages } from './lang/index.ts'

// A module of its own, so the server path of the request locale loads no
// catalog. It reads the languages of the catalogs, not their messages.

/**
 * The language of each default message in the source.
 *
 * @internal
 */
export const SOURCE_LANGUAGE = 'en'

/**
 * The locales that ui has the text of: English, then the language of each
 * translation in `lang/`, in name order. Each locale is a language subtag with
 * no region, such as `es`. An app gives this list to the `locales` of its
 * `LocaleProvider`, so the reader can choose each language of ui. A new
 * translation in `lang/` adds its locale to the list.
 */
export const CATALOG_LOCALES: readonly [string, ...string[]] = [SOURCE_LANGUAGE, ...languages]

/**
 * The language subtag of a BCP 47 tag, in lowercase, such as `es` for `es-MX`.
 *
 * @internal
 */
export function getIntlLanguage(tag: string): string {
	return tag.split('-')[0]?.toLowerCase() ?? ''
}

/**
 * The canonical form of a BCP 47 tag, such as `en-US` for `en-us`. A text that
 * a server writes in `ui/server` records its locale in this form.
 *
 * @internal
 */
export function canonicalLocale(tag: string): string {
	return Intl.getCanonicalLocales(tag)[0] ?? tag
}

/**
 * Whether a text that a server wrote is in `locale`, the locale that a unit
 * reads: its `locale`, or the locale of its `LocaleProvider`. A tag in another
 * case is the same locale. A unit with no locale reads the default of the
 * runtime, which the server cannot know, so no text is in it.
 *
 * @internal
 */
export function inLocale(text: { locale: string }, locale: string | undefined): boolean {
	return locale !== undefined && text.locale === canonicalLocale(locale)
}
