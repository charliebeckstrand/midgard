import { Textarea } from 'ui/textarea'
import { drafts } from './drafts.ts'

export default function TextareaPlayground() {
	return (
		<Textarea
			aria-label="Comment"
			placeholder="Leave a comment"
			defaultValue={drafts.releaseNotes}
		/>
	)
}
