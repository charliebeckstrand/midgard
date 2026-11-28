import api from 'virtual:docs/api/providers/density'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import DensityPlayground from './playground.tsx'

export default function DensityProviderPage() {
	return (
		<>
			<ExamplePlayground of={DensityPlayground} api={api} viewport page />
			<ApiTable api={api} />
		</>
	)
}
