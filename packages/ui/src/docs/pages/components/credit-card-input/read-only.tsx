import { CreditCardInput } from 'ui/credit-card-input'
import { Field, Label } from 'ui/fieldset'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Card number</Label>
			<CreditCardInput defaultValue="4242424242424242" readOnly />
		</Field>
	)
}
