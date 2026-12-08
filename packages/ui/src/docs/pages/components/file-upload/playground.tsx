import type { FileUploadDropProps } from 'ui/file-upload'
import { FileUploadDrop } from 'ui/file-upload'

const files = [new File(['%PDF'], 'contract.pdf', { type: 'application/pdf' })]

export default function FileUploadPlayground(props: FileUploadDropProps) {
	return <FileUploadDrop defaultValue={files} {...props} />
}
