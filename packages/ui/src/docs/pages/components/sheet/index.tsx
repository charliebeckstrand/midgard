import api from 'virtual:docs/api/components/sheet'
import { ApiTable, Example, FrameDefaults, Playground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import InAContainer from './in-a-container.tsx'
import SheetPlayground from './playground.tsx'
import WithForm from './with-form.tsx'

export default function SheetPage() {
	return (
		<FrameDefaults viewport>
			<Playground of={SheetPlayground} api={api} />
			<Example of={WithForm} />
			<Example of={InAContainer} />
			<Example of={Controlled} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
