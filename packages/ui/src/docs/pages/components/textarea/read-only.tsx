import { Field, Label } from 'ui/fieldset'
import { Textarea } from 'ui/textarea'
import { drafts } from './drafts.ts'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Bio</Label>
			<Textarea readOnly defaultValue={drafts.bio} />
		</Field>
	)
}
