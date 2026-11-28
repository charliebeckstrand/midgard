import { Field, Label, Message } from 'ui/fieldset'
import { MaskInput, phoneMask } from 'ui/mask-input'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Phone</Label>
			<MaskInput mask={phoneMask()} defaultValue="415555" />
			<Message>Enter all 10 digits of the phone number.</Message>
		</Field>
	)
}
