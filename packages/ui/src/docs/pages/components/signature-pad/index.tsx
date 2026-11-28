import api from 'virtual:docs/api/components/signature-pad'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import ImperativeHandle from './imperative-handle.tsx'
import InAForm from './in-a-form.tsx'
import SignaturePadPlayground from './playground.tsx'
import PreviewAndDownload from './preview-and-download.tsx'
import ReadOnly from './read-only.tsx'
import StrokeStyle from './stroke-style.tsx'

export default function SignaturePadPage() {
	return (
		<>
			<ExamplePlayground of={SignaturePadPlayground} api={api} free={{ placeholder: '' }} />
			<Example of={PreviewAndDownload} />
			<Example of={ImperativeHandle} />
			<Example of={StrokeStyle} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={InAForm} />
			<ApiTable api={api} />
		</>
	)
}
