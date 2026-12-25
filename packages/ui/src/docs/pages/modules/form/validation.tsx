import { Field, Label, Message } from 'ui/fieldset'
import { Form, FormSubmit } from 'ui/modules/form'
import { PasswordInput } from 'ui/password-input'
import { Stack } from 'ui/structure/stack'

export default function Validation() {
	return (
		<Form
			defaultValues={{ password: '', confirm: '' }}
			validate={{
				password: (value) => {
					const issues: string[] = []

					if (value.length < 8) issues.push('Use at least 8 characters.')

					if (!/\d/.test(value)) issues.push('Add a number.')

					return issues
				},
				confirm: (value, values) =>
					value === values.password ? undefined : 'Enter the same password again.',
			}}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field name="password" autoComplete="new-password">
					<Label>Password</Label>
					<PasswordInput />
					<Message all />
				</Field>
				<Field name="confirm" autoComplete="new-password">
					<Label>Confirm password</Label>
					<PasswordInput />
				</Field>
				<FormSubmit>Create account</FormSubmit>
			</Stack>
		</Form>
	)
}
