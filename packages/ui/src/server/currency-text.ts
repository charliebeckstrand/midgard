import { currencyParts } from '../components/currency-input/currency-input-utilities'
import { CATALOG_LOCALES } from '../primitives/intl/intl-language'

/**
 * A currency, a locale, and the affix that a server wrote for them, such as
 * `{ currency: 'USD', locale: 'en-CA', symbol: 'US$', symbolIsPrefix: true }`.
 * Give it to `CurrencyInput` as its `currencyText`. While it is for the
 * currency and the locale of the field, the browser shows the affix of the
 * server in each render.
 *
 * @see {@link formatCurrencyText}
 */
export type CurrencyText = {
	/** The ISO 4217 code, in upper case. */
	currency: string
	/** The canonical BCP 47 tag. */
	locale: string
	/** The symbol that the server wrote, such as `US$`. */
	symbol: string
	/** Whether the symbol goes before the number. */
	symbolIsPrefix: boolean
}

/**
 * Writes the affix of a currency field on the server, so that the first paint
 * shows the affix and the browser does not write it again.
 *
 * The symbol and its slot come from the currency data of the JavaScript
 * engine, and two engines can have different data, such as Node on the server
 * and an older browser. Then the hydration render writes another symbol, or
 * puts it in the other slot, and React renders the tree again from the start.
 * Thus the affix that the first paint shows is written one time, here, and the
 * page passes it.
 *
 * @param currency - The ISO 4217 code of the field.
 * @param locale - The locale of the field: its `locale`, or the locale of its
 * `LocaleProvider`. The default is the source locale of the catalogs of ui.
 * A field with no locale reads the default of the runtime, so no text is for
 * it.
 * @returns The {@link CurrencyText}.
 * @example
 * ```ts
 * formatCurrencyText('USD', 'en-CA')
 * ```
 */
export function formatCurrencyText(
	currency: string,
	locale: string = CATALOG_LOCALES[0],
): CurrencyText {
	const { symbol, symbolIsPrefix } = currencyParts(currency, locale)

	return {
		currency: currency.toUpperCase(),
		locale: Intl.getCanonicalLocales(locale)[0] ?? locale,
		symbol,
		symbolIsPrefix,
	}
}
