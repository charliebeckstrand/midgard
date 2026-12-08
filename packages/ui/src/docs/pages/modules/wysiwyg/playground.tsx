import type { WysiwygProps } from 'ui/modules/wysiwyg'
import { Wysiwyg, WysiwygToolbar } from 'ui/modules/wysiwyg'
import { drafts } from './drafts.ts'

export default function WysiwygPlayground(props: WysiwygProps) {
	return (
		<Wysiwyg
			aria-label="Message"
			placeholder="Write a message"
			defaultValue={drafts.notes}
			{...props}
		>
			<WysiwygToolbar />
		</Wysiwyg>
	)
}
