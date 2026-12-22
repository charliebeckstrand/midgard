import { Wysiwyg, WysiwygToolbar } from 'ui/modules/wysiwyg'
import { drafts } from './drafts.ts'

export default function WysiwygPlayground() {
	return (
		<Wysiwyg aria-label="Message" placeholder="Write a message" defaultValue={drafts.notes}>
			<WysiwygToolbar />
		</Wysiwyg>
	)
}
