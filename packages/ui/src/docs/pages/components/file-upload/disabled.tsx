import { Field, Label } from 'ui/fieldset'
import { FileUploadInput } from 'ui/file-upload'

export default function Disabled() {
	return (
		<Field>
			<Label>Attachments</Label>
			<FileUploadInput disabled />
		</Field>
	)
}
