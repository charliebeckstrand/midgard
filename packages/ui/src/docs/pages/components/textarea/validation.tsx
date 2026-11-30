import { Field, Label, Message } from 'ui/fieldset'
import { Textarea } from 'ui/textarea'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Comment</Label>
			<Textarea placeholder="Leave a comment" />
			<Message>Enter a comment.</Message>
		</Field>
	)
}
