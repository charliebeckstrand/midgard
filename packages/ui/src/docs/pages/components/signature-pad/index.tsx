import api from 'virtual:docs/api/components/signature-pad'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import ImperativeHandle from './imperative-handle.tsx'
import InAForm from './in-a-form.tsx'
import SignaturePadPlayground from './playground.tsx'
import PreviewAndDownload from './preview-and-download.tsx'
import StrokeStyle from './stroke-style.tsx'

export default function SignaturePadPage() {
	return (
		<>
			<ExamplePlayground
				of={SignaturePadPlayground}
				api={api}
				free={{ placeholder: '' }}
				values={{ clearable: [false, true] }}
			/>
			<Example of={PreviewAndDownload} />
			<Example of={ImperativeHandle} />
			<Example of={StrokeStyle} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={SignaturePadPlayground} state="disabled" />
			<ExampleState of={SignaturePadPlayground} state="readOnly" />
			<Example of={InAForm} />
			<ApiTable api={api} />
		</>
	)
}
