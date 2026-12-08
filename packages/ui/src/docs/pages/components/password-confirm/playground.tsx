import { Field, Label } from 'ui/fieldset'
import type { PasswordConfirmProps } from 'ui/password-confirm'
import { PasswordConfirm, PasswordConfirmNew, PasswordConfirmRepeat } from 'ui/password-confirm'

export default function PasswordConfirmPlayground(props: PasswordConfirmProps) {
	return (
		<PasswordConfirm {...props} warning="Enter the same password again.">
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
