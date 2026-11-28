import { Field, Label } from 'ui/fieldset'
import { Textarea } from 'ui/textarea'
import { drafts } from './drafts.ts'

export default function Disabled() {
	return (
		<Field>
			<Label>Release notes</Label>
			<Textarea disabled defaultValue={drafts.releaseNotes} />
		</Field>
	)
}
