import api from 'virtual:docs/api/structure/container'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import ContainerPlayground from './playground.tsx'

export default function ContainerPage() {
	return (
		<>
			<ExamplePlayground of={ContainerPlayground} api={api} omit={['width']} />
			<ApiTable api={api} />
		</>
	)
}
