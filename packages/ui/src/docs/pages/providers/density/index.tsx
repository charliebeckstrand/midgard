import api from 'virtual:docs/api/providers/density'
import { ApiTable, Playground } from '../../../kit/index.ts'
import DensityPlayground from './playground.tsx'

export default function DensityProviderPage() {
	return (
		<>
			<Playground of={DensityPlayground} api={api} viewport page />
			<ApiTable api={api} />
		</>
	)
}
