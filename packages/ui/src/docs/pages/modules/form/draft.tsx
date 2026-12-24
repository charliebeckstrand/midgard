import { Field, Label } from 'ui/fieldset'
import { Form, FormDraft, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { Textarea } from 'ui/textarea'

export default function Draft() {
	return (
		<Form defaultValues={{ bio: '' }}>
			<Stack gap="lg">
				<Text tone="muted">Type a bio, then refresh the page.</Text>
				<Field>
					<Label>Bio</Label>
					<Textarea name="bio" rows={3} />
				</Field>
				<FormSubmit>Save</FormSubmit>
				<FormDraft name="docs:bio" />
			</Stack>
		</Form>
	)
}
