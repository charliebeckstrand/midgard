import { Control } from 'ui/control'
import { Field, Label } from 'ui/fieldset'
import { TagInput } from 'ui/tag-input'
import { topics } from '../../../data/topics.ts'

// TagInput takes no `readOnly` prop. It reads the read-only state of an enclosing Control.
export default function ReadOnly() {
	return (
		<Control readOnly>
			<Field>
				<Label>Topics</Label>
				<TagInput defaultValue={[topics.billing, topics.invoices]} />
			</Field>
		</Control>
	)
}
