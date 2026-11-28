import { Field, Label } from 'ui/fieldset'
import { TagInput } from 'ui/tag-input'
import { topics } from '../../../data/topics.ts'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Topics</Label>
			<TagInput readOnly defaultValue={[topics.billing, topics.invoices]} />
		</Field>
	)
}
