import api from 'virtual:docs/api/components/status'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import StatusPlayground from './playground.tsx'

export default function StatusPage() {
	return (
		<>
			<ExamplePlayground of={StatusPlayground} api={api} />
			<ApiTable api={api} />
		</>
	)
}
