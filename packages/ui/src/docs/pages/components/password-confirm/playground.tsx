import { Field, Label } from 'ui/fieldset'
import { PasswordConfirm, PasswordConfirmNew, PasswordConfirmRepeat } from 'ui/password-confirm'

export default function PasswordConfirmPlayground() {
	return (
		<PasswordConfirm warning="Enter the same password again.">
			<Field>
				<Label>Password</Label>
				<PasswordConfirmNew placeholder="Enter password" autoComplete="new-password" />
			</Field>
			<Field>
				<Label>Confirm password</Label>
				<PasswordConfirmRepeat placeholder="Confirm password" autoComplete="new-password" />
			</Field>
		</PasswordConfirm>
	)
}
