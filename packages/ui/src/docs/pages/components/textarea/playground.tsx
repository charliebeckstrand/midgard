import { Textarea, type TextareaProps } from 'ui/textarea'
import { drafts } from './drafts.ts'

export default function TextareaPlayground(props: TextareaProps) {
	return (
		<Textarea
			aria-label="Comment"
			placeholder="Leave a comment"
			defaultValue={drafts.releaseNotes}
			{...props}
		/>
	)
}
