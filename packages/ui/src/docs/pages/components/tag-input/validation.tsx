import { Field, Label, Message } from 'ui/fieldset'
import { TagInput } from 'ui/tag-input'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Skills</Label>
			<TagInput />
			<Message>Add at least one skill.</Message>
		</Field>
	)
}
