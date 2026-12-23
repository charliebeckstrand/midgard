import { FileUploadDrop } from 'ui/file-upload'

const files = [new File(['%PDF'], 'contract.pdf', { type: 'application/pdf' })]

export default function FileUploadPlayground() {
	return <FileUploadDrop defaultValue={files} />
}
