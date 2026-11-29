import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

const taken = ['admin', 'wade']

export default function ServerErrors() {
	return (
		<Form
			defaultValues={{ username: 'wade' }}
			validate={{ username: (value) => (value ? undefined : 'Enter a username.') }}
			onSubmit={async ({ username }) => {
				await new Promise((resolve) => setTimeout(resolve, 1000))

				return taken.includes(username)
					? { fieldErrors: { username: 'Enter a different username. This one is taken.' } }
					: undefined
			}}
		>
			<Stack gap="lg">
				<Field autoComplete="username">
					<Label>Username</Label>
					<Input name="username" />
					<Message name="username" />
				</Field>
				<FormSubmit>Register</FormSubmit>
			</Stack>
		</Form>
	)
}
