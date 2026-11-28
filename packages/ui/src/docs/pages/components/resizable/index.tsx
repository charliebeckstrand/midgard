import api from 'virtual:docs/api/components/resizable'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import ResizablePlayground from './playground.tsx'
import ThreePanels from './three-panels.tsx'

export default function ResizablePage() {
	return (
		<>
			<ExamplePlayground of={ResizablePlayground} api={api} />
			<Example of={ThreePanels} />
			<ApiTable api={api} />
		</>
	)
}
