import { Field, Label } from 'ui/fieldset'
import { Form, FormDraft, FormReset, FormSubmit } from 'ui/modules/form'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { Textarea } from 'ui/textarea'

export default function Draft() {
	return (
		<Form defaultValues={{ bio: '' }}>
			<FormDraft name="docs:bio" />
			<Stack gap="lg">
				<Text tone="muted">Type a bio, then refresh the page.</Text>
				<Field>
					<Label>Bio</Label>
					<Textarea name="bio" rows={3} />
				</Field>
				<Flex gap="sm">
					<FormSubmit>Save</FormSubmit>
					<FormReset variant="plain">Discard</FormReset>
				</Flex>
			</Stack>
		</Form>
	)
}
