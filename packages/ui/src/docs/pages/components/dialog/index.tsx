import api from 'virtual:docs/api/components/dialog'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import AutoWidth from './auto-width.tsx'
import Controlled from './controlled.tsx'
import LongContent from './long-content.tsx'
import DialogPlayground from './playground.tsx'
import WithForm from './with-form.tsx'

export default function DialogPage() {
	return (
		<FrameDefaults viewport>
			<ExamplePlayground of={DialogPlayground} api={api} component="DialogPanel" />
			<Example of={WithForm} />
			<Example of={LongContent} />
			<Example of={AutoWidth} />
			<ExampleControlled of={Controlled} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
