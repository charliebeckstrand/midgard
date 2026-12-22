import api from 'virtual:docs/api/components/sheet'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import InAContainer from './in-a-container.tsx'
import SheetPlayground from './playground.tsx'
import WithForm from './with-form.tsx'

export default function SheetPage() {
	return (
		<FrameDefaults viewport>
			<ExamplePlayground of={SheetPlayground} api={api} component="SheetPanel" />
			<Example of={WithForm} />
			<Example of={InAContainer} />
			<ExampleControlled of={Controlled} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
