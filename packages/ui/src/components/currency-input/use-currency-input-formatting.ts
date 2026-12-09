'use client'

import { useMemo } from 'react'
import { currencyParts } from './currency-input-utilities'

type CurrencyFormattingOptions = {
	/** ISO 4217 currency code. Defaults to `USD`. */
	currency?: string
	/** BCP 47 locale tag. Defaults to the runtime default. */
	locale?: string
	/** Override the number of fraction digits. Defaults to the currency's standard. */
	precision?: number
}

/** Writes the number of a currency amount without the currency symbol. */
type CurrencyDisplayFormatter = {
	format: (value: number) => string
}

type CurrencyFormattingResult = {
	displayFormatter: CurrencyDisplayFormatter
	symbol: string
	symbolIsPrefix: boolean
	group: string
	decimal: string
	maxFractionDigits: number
}

export function useCurrencyInputFormatting({
	currency = 'USD',
	locale,
	precision,
}: CurrencyFormattingOptions): CurrencyFormattingResult {
	// `numberingSystem: 'latn'` pins ASCII digits; the editing parser only
	// recognizes 0-9 and strips native digits (ar-EG, fa-IR, ne-NP).
	// The currency style supplies the separators for display, editing, and
	// parsing. The decimal style of some locales writes other separators
	// (fr-CH, de-AT), so no part of the editor uses it. `useGrouping: true`
	// groups each integer of four digits or more, as `formatEditing` does.
	const formatter = useMemo(
		() =>
			new Intl.NumberFormat(locale, {
				style: 'currency',
				currency,
				numberingSystem: 'latn',
				useGrouping: true,
				...(precision !== undefined && {
					minimumFractionDigits: precision,
					maximumFractionDigits: precision,
				}),
			}),
		[locale, currency, precision],
	)

	const { symbol, symbolIsPrefix, group, decimal } = useMemo(
		() => currencyParts(currency, locale),
		[currency, locale],
	)

	const maxFractionDigits = useMemo(
		() => formatter.resolvedOptions().maximumFractionDigits ?? 2,
		[formatter],
	)

	// The display writes the number parts of the currency style. The affix
	// shows the symbol, so the display drops the symbol and the literal text
	// around it, such as a space or a bidi mark. The minus sign stays as the
	// locale writes it (sv-SE U+2212), and `formatEditing` reads it as "-".
	const displayFormatter = useMemo<CurrencyDisplayFormatter>(
		() => ({
			format: (value) =>
				formatter
					.formatToParts(value)
					.filter((part) => part.type !== 'currency' && part.type !== 'literal')
					.map((part) => part.value)
					.join(''),
		}),
		[formatter],
	)

	return { displayFormatter, symbol, symbolIsPrefix, group, decimal, maxFractionDigits }
}
