import { CurrencyInput } from 'ui/currency-input'
import { Field, Label } from 'ui/fieldset'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Balance</Label>
			<CurrencyInput currency="USD" defaultValue={1250} readOnly />
		</Field>
	)
}
