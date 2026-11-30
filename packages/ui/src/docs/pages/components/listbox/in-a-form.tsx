import { Field, Label, Message } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { Form, FormSubmit } from 'ui/modules/form'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { tagWords } from './tags.ts'

const tags = Object.values(tagWords)

type Issue = { tag: string | null }

const defaultValues: Issue = { tag: null }

export default function InAForm() {
	return (
		<Form
			defaultValues={defaultValues}
			validate={{ tag: (value) => (value === null ? 'Select a tag.' : undefined) }}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field>
					<Label>Tag</Label>
					<Listbox
						name="tag"
						required
						placeholder="Select a tag"
						displayValue={(tag: string) => tag}
					>
						{tags.map((tag) => (
							<ListboxOption key={tag} value={tag}>
								<ListboxLabel>{tag}</ListboxLabel>
							</ListboxOption>
						))}
					</Listbox>
					<Message name="tag" />
				</Field>
				<Flex>
					<FormSubmit>Save issue</FormSubmit>
				</Flex>
			</Stack>
		</Form>
	)
}
