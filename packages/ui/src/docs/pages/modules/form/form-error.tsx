import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormError, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

export default function FormErrorExample() {
	// The server refuses the pair of values, not one field, so the issue belongs
	// to the whole form. The next submit clears it.
	return (
		<Form
			defaultValues={{ email: 'wade@example.com', password: 'wrong' }}
			onSubmit={async ({ password }) => {
				await new Promise((resolve) => setTimeout(resolve, 1000))

				return password === 'secret' ? undefined : { formError: 'Invalid email or password.' }
			}}
		>
			<Stack gap="lg">
				<FormError />
				<Field name="email" autoComplete="email">
					<Label>Email</Label>
					<Input type="email" />
				</Field>
				<Field name="password" autoComplete="current-password">
					<Label>Password</Label>
					<Input type="password" />
				</Field>
				<FormSubmit>Sign in</FormSubmit>
			</Stack>
		</Form>
	)
}
