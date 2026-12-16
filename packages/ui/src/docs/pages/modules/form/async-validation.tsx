import { Description, Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormSubmit, useFormField } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

const taken = ['admin', 'wade']

/** Asks a fake server if the username is taken. */
async function isTaken(username: string) {
	await new Promise((resolve) => setTimeout(resolve, 600))

	return taken.includes(username)
}

/** Tells the reader that the check waits. */
function UsernameDescription() {
	const field = useFormField('username')

	return (
		<Description>
			{field?.validating ? 'The server checks the username.' : 'Try "admin" or "wade".'}
		</Description>
	)
}

export default function AsyncValidation() {
	return (
		<Form
			defaultValues={{ username: '' }}
			validateOn="change"
			validate={{
				username: {
					validate: async (value) => {
						if (!value) return 'Enter a username.'

						return (await isTaken(value))
							? 'Enter a different username. This one is taken.'
							: undefined
					},
					debounce: 400,
				},
			}}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field autoComplete="username">
					<Label>Username</Label>
					<UsernameDescription />
					<Input name="username" />
					<Message name="username" />
				</Field>
				<FormSubmit>Register</FormSubmit>
			</Stack>
		</Form>
	)
}
