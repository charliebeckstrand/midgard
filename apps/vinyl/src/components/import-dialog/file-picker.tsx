'use client'

import { Upload } from 'lucide-react'
import { DialogBody } from 'ui/dialog'
import { Field, Message } from 'ui/fieldset'
import { FileUploadDrop } from 'ui/file-upload'
import { Icon } from 'ui/icon'
import { Link } from 'ui/link'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { PickedFile } from './use-file-pick'
import { useFilePick } from './use-file-pick'

/** The page of Discogs that makes the file. */
const DISCOGS_EXPORT = 'https://www.discogs.com/users/export'

/** What a file with no collection says. */
export const REFUSED = "This isn't a collection file."

/** The choice of a file. */
export function FilePicker({ onPick }: { onPick: (file: PickedFile) => void }) {
	const upload = useFilePick(onPick)

	return (
		<DialogBody>
			<Stack gap="md">
				<Field>
					<FileUploadDrop {...upload}>
						<Icon icon={<Upload />} />
						Choose a file
					</FileUploadDrop>

					{upload.invalid && <Message severity="error">{REFUSED}</Message>}
				</Field>

				<Text tone="muted">
					Use a CSV from{' '}
					<Link href={DISCOGS_EXPORT} target="_blank" underline>
						Discogs
					</Link>{' '}
					or this app.
				</Text>
			</Stack>
		</DialogBody>
	)
}
