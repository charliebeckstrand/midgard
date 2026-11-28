import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Text } from 'ui/text'
import { Textarea } from 'ui/textarea'
import { drafts } from './drafts.ts'

export default function Controlled() {
	const [notes, setNotes] = useState(drafts.releaseNotes)

	return (
		<>
			<Field>
				<Label>Release notes</Label>
				<Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
			</Field>
			<Text>Value: {notes || 'Empty'}</Text>
		</>
	)
}
