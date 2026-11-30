import { Field, Label, Message } from 'ui/fieldset'
import { PasswordInput } from 'ui/password-input'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Password</Label>
			<PasswordInput placeholder="Enter password" />
			<Message>Enter a password.</Message>
		</Field>
	)
}
