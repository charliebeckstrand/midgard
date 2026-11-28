import api from 'virtual:docs/api/structure/box'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import BoxPlayground from './playground.tsx'

export default function BoxPage() {
	return (
		<>
			<ExamplePlayground of={BoxPlayground} api={api} start={{ p: 'lg' }} />
			<ApiTable api={api} />
		</>
	)
}
