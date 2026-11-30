import { FileUploadInput } from 'ui/file-upload'

const files = [new File(['%PDF'], 'contract.pdf', { type: 'application/pdf' })]

export default function ReadOnly() {
	return <FileUploadInput aria-label="Attachments" readOnly defaultValue={files} />
}
