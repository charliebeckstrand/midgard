import { Field, Label } from 'ui/fieldset'
import { Wysiwyg, WysiwygToolbar } from 'ui/modules/wysiwyg'
import { drafts } from './drafts.ts'

export default function Wrapped() {
	// With collapse={false}, the groups that the row cannot hold wrap onto more
	// rows, and no group waits behind More.
	return (
		<Field className="max-w-72">
			<Label>Release notes</Label>
			<Wysiwyg defaultValue={drafts.release}>
				<WysiwygToolbar collapse={false} />
			</Wysiwyg>
		</Field>
	)
}
