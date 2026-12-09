import { describe, expect, it, vi } from 'vitest'
import { CurrencyInput } from '../../components/currency-input'
import { formatCurrencyText } from '../../server/currency-text'
import { attach } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

/**
 * Makes `Intl` write the symbol `US$` after the number, as the currency data of
 * another JavaScript engine can. Call it after the server render and before
 * the hydration. The setup of the tests restores the spy after each case.
 */
function writeOtherCurrencyData() {
	const formatToParts = Intl.NumberFormat.prototype.formatToParts

	vi.spyOn(Intl.NumberFormat.prototype, 'formatToParts').mockImplementation(function (
		this: Intl.NumberFormat,
		value,
	) {
		const parts = formatToParts.call(this, value)

		const symbol = parts.filter((part) => part.type === 'currency')

		return [
			...parts.filter((part) => part.type !== 'currency'),
			...symbol.map((part) => ({ ...part, value: 'US$' })),
		]
	})
}

/** The text of each affix slot of the field in `container`. */
function affixes(container: Element) {
	const affix = (slot: string) =>
		container.querySelector(`[data-slot="${slot}"]`)?.textContent ?? null

	return { prefix: affix('prefix'), suffix: affix('suffix') }
}

// The symbol of a currency and its slot come from the currency data of the
// JavaScript engine, and the engine of a browser can have other data than
// the engine of the server.
describe('CurrencyInput hydration when the browser has other currency data', () => {
	it('shows the affix of the server from a currencyText, with no mismatch', () => {
		const element = (
			<CurrencyInput
				aria-label="Amount"
				currency="USD"
				locale="en-US"
				currencyText={formatCurrencyText('USD', 'en-US')}
				defaultValue={1234.5}
			/>
		)

		const container = attach(serverMarkup(element))

		expect(affixes(container)).toEqual({ prefix: '$', suffix: null })

		writeOtherCurrencyData()

		const { onRecoverableError, consoleError } = hydrate(container, element)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(affixes(container)).toEqual({ prefix: '$', suffix: null })
	})

	it('writes the affix of the browser with no currencyText, so the hydration does not match', () => {
		const element = (
			<CurrencyInput aria-label="Amount" currency="USD" locale="en-US" defaultValue={1234.5} />
		)

		const container = attach(serverMarkup(element))

		writeOtherCurrencyData()

		const { onRecoverableError } = hydrate(container, element)

		expect(onRecoverableError).toHaveBeenCalled()

		expect(affixes(container)).toEqual({ prefix: null, suffix: 'US$' })
	})
})
