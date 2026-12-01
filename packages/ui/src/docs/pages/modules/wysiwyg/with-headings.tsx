import { Field, Label } from 'ui/fieldset'
import { Wysiwyg, WysiwygToolbar } from 'ui/modules/wysiwyg'
import { drafts } from './drafts.ts'

export default function WithHeadings() {
	// H1, H2, and H3 are toggles, as Bold is. The level of the selection is
	// pressed, and a press on it makes text again. Mod+Alt+1 to 3 do the same,
	// and Mod+Alt+0 makes text.
	return (
		<Field>
			<Label>Release notes</Label>
			<Wysiwyg defaultValue={drafts.release}>
				<WysiwygToolbar
					actions={['bold', 'italic', 'heading1', 'heading2', 'heading3', 'bulletList', 'link']}
				/>
			</Wysiwyg>
		</Field>
	)
}
