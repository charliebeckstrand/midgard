import api from 'virtual:docs/api/modules/kanban'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Disabled from './disabled.tsx'
import KanbanPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'

export default function KanbanPage() {
	return (
		<>
			<ExamplePlayground of={KanbanPlayground} api={api} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
