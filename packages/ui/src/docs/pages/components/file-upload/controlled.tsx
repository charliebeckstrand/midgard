import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { FileUploadInput, formatFileNames } from 'ui/file-upload'
import { Text } from 'ui/text'

export default function Controlled() {
	const [files, setFiles] = useState<File[]>([])

	return (
		<>
			<Field>
				<Label>Attachments</Label>
				<FileUploadInput multiple value={files} onValueChange={setFiles} />
			</Field>
			<Text>Value: {formatFileNames(files) ?? 'Empty'}</Text>
		</>
	)
}
