import { useState } from 'react'
import { Alert } from 'ui/alert'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import type { SubmitOutcome } from 'ui/modules/form'
import { Form, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

type Subscription = { email: string }

// `fail` makes the mock server refuse the submit.
export default function SuccessAndFailure({ fail }: { fail: boolean }) {
	const [outcome, setOutcome] = useState<SubmitOutcome<Subscription>>()

	return (
		<Stack gap="lg">
			<Form
				defaultValues={{ email: 'wade@example.com' }}
				onSubmit={async () => {
					await new Promise((resolve) => setTimeout(resolve, 1000))

					if (fail) throw new Error('Service unavailable')
				}}
				onSettled={setOutcome}
			>
				<Stack gap="lg">
					<Field autoComplete="email">
						<Label>Email</Label>
						<Input name="email" type="email" />
					</Field>
					<FormSubmit>Subscribe</FormSubmit>
				</Stack>
			</Form>
			{outcome && (
				<Alert
					severity={outcome.ok ? 'success' : 'error'}
					description={
						outcome.ok
							? `${outcome.values.email} is on the list.`
							: 'The server is busy. Try again in a minute.'
					}
				/>
			)}
		</Stack>
	)
}
