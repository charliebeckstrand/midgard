import { Plus, Trash } from 'lucide-react'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { Field, Label, Message } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Input } from 'ui/input'
import { List, ListItem } from 'ui/list'
import { Form, FormSubmit, useFormField, useFormList } from 'ui/modules/form'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

type Guest = { name: string; email: string }

function Guests() {
	const guests = useFormList<Guest>('guests')

	const issue = useFormField('guests')?.errors?.[0]

	return (
		<Stack gap="md">
			<List
				items={guests.rows}
				getKey={(row) => row.key}
				variant="outline"
				keepFocusOnRemove
				aria-label="Guests"
			>
				{(row) => (
					<ListItem>
						<Flex gap="sm" align="center" className="flex-1">
							<Columns columns={{ initial: 1, sm: 2 }} gap="sm" className="flex-1">
								<Field>
									<Label>Name</Label>
									<Input name={row.name('name')} />
									<Message name={row.name('name')} />
								</Field>
								<Field>
									<Label>Email</Label>
									<Input name={row.name('email')} type="email" />
									<Message name={row.name('email')} />
								</Field>
							</Columns>
							<IconButton
								variant="plain"
								color="red"
								aria-label={`Remove guest ${row.index + 1}`}
								onClick={() => guests.remove(row.index)}
								icon={<Trash />}
							/>
						</Flex>
					</ListItem>
				)}
			</List>
			{issue ? <Alert severity="warning" title={issue} /> : null}
			<Button
				type="button"
				variant="bare"
				prefix={<Icon icon={<Plus />} />}
				onClick={() => guests.append({ name: '', email: '' })}
			>
				Add guest
			</Button>
		</Stack>
	)
}

export default function RepeatingFields() {
	return (
		<Form<{ guests: Guest[] }>
			defaultValues={{
				guests: [
					{ name: 'Wade Cooper', email: 'wade@example.com' },
					{ name: '', email: 'wade@example.com' },
				],
			}}
			validate={{
				guests: {
					validate: (guests) => (guests.length > 0 ? undefined : 'No guests added'),
					row: {
						name: (value) => (value ? undefined : 'Enter a name.'),
						email: (value, { guests }, _guest, index) =>
							guests.some((guest, at) => at < index && guest.email === value)
								? 'Enter a different email for each guest.'
								: undefined,
					},
				},
			}}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Guests />
				<FormSubmit>Send invitations</FormSubmit>
			</Stack>
		</Form>
	)
}
