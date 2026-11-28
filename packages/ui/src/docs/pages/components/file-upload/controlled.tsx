import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { FileUploadInput } from 'ui/file-upload'

export default function Controlled() {
	const [files, setFiles] = useState<File[]>([])

	return (
		<Field>
			<Label>Attachments</Label>
			<FileUploadInput multiple value={files} onValueChange={setFiles} />
		</Field>
	)
}
