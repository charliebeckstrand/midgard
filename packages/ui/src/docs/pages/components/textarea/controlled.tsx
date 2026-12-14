import { useState } from 'react'
import { Textarea } from 'ui/textarea'
import { drafts } from './drafts.ts'

export default function Controlled() {
	const [value, setValue] = useState(drafts.releaseNotes)

	return (
		<Textarea
			aria-label="Comment"
			placeholder="Leave a comment"
			value={value}
			onValueChange={setValue}
		/>
	)
}
