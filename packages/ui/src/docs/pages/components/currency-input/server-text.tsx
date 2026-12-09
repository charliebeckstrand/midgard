import { CurrencyInput } from 'ui/currency-input'
import { Field, Label } from 'ui/fieldset'
import type { CurrencyText } from 'ui/server'

/**
 * The affix of the field, as a server loader writes it with
 * `formatCurrencyText`: `formatCurrencyText('USD', 'en-CA')`.
 */
const TOTAL_TEXT: CurrencyText = {
	currency: 'USD',
	locale: 'en-CA',
	symbol: 'US$',
	symbolIsPrefix: true,
}

/**
 * The field shows the affix of the server from the first paint, and a browser
 * with other currency data does not change it.
 */
export default function ServerText() {
	return (
		<Field>
			<Label>Order total</Label>
			<CurrencyInput currency="USD" locale="en-CA" currencyText={TOTAL_TEXT} defaultValue={2499} />
		</Field>
	)
}
