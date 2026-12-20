import api from 'virtual:docs/api/components/toast'
import { ApiTable, Example, ExamplePlayground, FrameDefaults } from '../../../kit/index.ts'
import DismissReason from './dismiss-reason.tsx'
import InfiniteDuration from './infinite-duration.tsx'
import Max from './max.tsx'
import ToastPlayground from './playground.tsx'
import Severity from './severity.tsx'
import WithAction from './with-action.tsx'
import WithId from './with-id.tsx'

export default function ToastPage() {
	return (
		<FrameDefaults viewport>
			<ExamplePlayground of={ToastPlayground} api={api} />
			<Example of={Severity} />
			<Example of={WithAction} />
			<Example of={InfiniteDuration} />
			<Example of={WithId} />
			<Example of={DismissReason} />
			<Example of={Max} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
