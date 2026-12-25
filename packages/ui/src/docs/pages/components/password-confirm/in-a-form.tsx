import { Field, Label } from 'ui/fieldset'
import { Form, FormSubmit } from 'ui/modules/form'
import { PasswordConfirm, PasswordConfirmNew, PasswordConfirmRepeat } from 'ui/password-confirm'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

export default function InAForm() {
	return (
		<Form
			defaultValues={{ password: '', confirm: '' }}
			validate={{
				password: (value) => (value.length < 8 ? 'Use at least 8 characters.' : undefined),
				confirm: (value, values) =>
					value === values.password ? undefined : 'Enter the same password again.',
			}}
		>
			<Stack gap="lg">
				<PasswordConfirm warning="Enter the same password again.">
					<Field name="password">
						<Label>Password</Label>
						<PasswordConfirmNew autoComplete="new-password" />
					</Field>
					<Field name="confirm">
						<Label>Confirm password</Label>
						<PasswordConfirmRepeat autoComplete="new-password" />
					</Field>
				</PasswordConfirm>
				<Flex>
					<FormSubmit>Set password</FormSubmit>
				</Flex>
			</Stack>
		</Form>
	)
}
