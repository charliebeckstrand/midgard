import { Field, Label } from 'ui/fieldset'
import { FileUploadInput } from 'ui/file-upload'

const files = [new File(['%PDF'], 'contract.pdf', { type: 'application/pdf' })]

export default function ReadOnly() {
	return (
		<Field>
			<Label>Attachments</Label>
			<FileUploadInput readOnly defaultValue={files} />
		</Field>
	)
}
