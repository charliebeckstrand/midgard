import { useState } from 'react'
import { CodeBlock } from 'ui/code'
import { Field, Label } from 'ui/fieldset'
import { Wysiwyg, WysiwygToolbar } from 'ui/modules/wysiwyg'
import { drafts } from './drafts.ts'

export default function Controlled() {
	const [notes, setNotes] = useState(drafts.notes)

	// The value is the Markdown source of the field. The Actions cut a long
	// value, so the code block shows the whole source.
	return (
		<>
			<Field>
				<Label>Notes</Label>
				<Wysiwyg value={notes} onValueChange={setNotes}>
					<WysiwygToolbar />
				</Wysiwyg>
			</Field>
			{notes !== '' && <CodeBlock code={notes} lang="markdown" copy={false} />}
		</>
	)
}
