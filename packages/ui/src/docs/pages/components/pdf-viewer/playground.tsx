import { PdfViewer } from 'ui/pdf-viewer'
import quarterlyReport from './quarterly-report.pdf?url'

export default function PdfViewerPlayground() {
	return (
		<PdfViewer
			src={quarterlyReport}
			filename="quarterly-report.pdf"
			aria-label="Quarterly sales report"
		/>
	)
}
