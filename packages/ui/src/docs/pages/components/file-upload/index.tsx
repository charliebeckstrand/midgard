import api from 'virtual:docs/api/components/file-upload'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import FileUploadPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import RejectedFiles from './rejected-files.tsx'
import SelectedFiles from './selected-files.tsx'
import UploadProgress from './upload-progress.tsx'

export default function FileUploadPage() {
	return (
		<>
			<ExamplePlayground of={FileUploadPlayground} api={api} />
			<Example of={UploadProgress} />
			<Example of={RejectedFiles} />
			<Example of={SelectedFiles} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
