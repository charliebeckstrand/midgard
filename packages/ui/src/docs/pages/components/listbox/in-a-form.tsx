import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { Form, FormSubmit } from 'ui/modules/form'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { tags } from './tags.ts'

type Issue = { tag: string | null }

const defaultValues: Issue = { tag: null }

export default function InAForm() {
	return (
		<Form
			defaultValues={defaultValues}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field name="tag" required>
					<Label>Tag</Label>
					<Listbox placeholder="Select a tag" displayValue={(tag: string) => tag}>
						{tags.map((tag) => (
							<ListboxOption key={tag} value={tag}>
								<ListboxLabel>{tag}</ListboxLabel>
							</ListboxOption>
						))}
					</Listbox>
				</Field>
				<Flex>
					<FormSubmit>Save issue</FormSubmit>
				</Flex>
			</Stack>
		</Form>
	)
}
