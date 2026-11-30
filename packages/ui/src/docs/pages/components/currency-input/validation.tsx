import { CurrencyInput } from 'ui/currency-input'
import { Field, Label, Message } from 'ui/fieldset'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Amount</Label>
			<CurrencyInput currency="USD" defaultValue={0} />
			<Message>Enter an amount above zero.</Message>
		</Field>
	)
}
