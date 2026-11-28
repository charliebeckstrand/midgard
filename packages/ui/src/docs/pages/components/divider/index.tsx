import api from 'virtual:docs/api/components/divider'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import DividerPlayground from './playground.tsx'

export default function DividerPage() {
	return (
		<>
			<ExamplePlayground of={DividerPlayground} api={api} />
			<ApiTable api={api} />
		</>
	)
}
