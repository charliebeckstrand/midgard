import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Email</Label>
			<Input placeholder="wade@example.com" defaultValue="wade@example" />
			<Message>Enter a full email address, such as wade@example.com.</Message>
		</Field>
	)
}
