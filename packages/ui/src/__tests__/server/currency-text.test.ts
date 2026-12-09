// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { formatCurrencyText } from '../../server/currency-text'

// A server writes the affix of a currency field one time, so the browser shows
// that affix and does not write it again (CONVENTIONS §3.13).

describe('formatCurrencyText', () => {
	it('writes the symbol and its slot of the locale', () => {
		expect(formatCurrencyText('USD', 'en-US')).toEqual({
			currency: 'USD',
			locale: 'en-US',
			symbol: '$',
			symbolIsPrefix: true,
		})

		expect(formatCurrencyText('EUR', 'de-DE')).toEqual({
			currency: 'EUR',
			locale: 'de-DE',
			symbol: '€',
			symbolIsPrefix: false,
		})
	})

	it('writes the code in upper case and the canonical tag of the locale', () => {
		expect(formatCurrencyText('usd', 'en-ca')).toMatchObject({ currency: 'USD', locale: 'en-CA' })
	})

	it('writes in the source locale of the catalogs when no locale is given', () => {
		expect(formatCurrencyText('USD')).toMatchObject({ locale: 'en', symbol: '$' })
	})
})
