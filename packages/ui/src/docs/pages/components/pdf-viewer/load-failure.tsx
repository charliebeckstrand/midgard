import { PdfViewer } from 'ui/pdf-viewer'

export default function LoadFailure() {
	return <PdfViewer src="/missing-statement.pdf" aria-label="Statement" />
}
