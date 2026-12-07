import api from 'virtual:docs/api/providers/density'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import ContentByStep from './content-by-step.tsx'
import DensityPlayground from './playground.tsx'

const levels = [
	{ value: 'loose', label: 'Loose' },
	{ value: 'snug', label: 'Snug' },
	{ value: 'compact', label: 'Compact' },
] as const

export default function DensityProviderPage() {
	return (
		<>
			<ExamplePlayground of={DensityPlayground} api={api} viewport page />
			<Example
				of={ContentByStep}
				controls={{ density: { label: 'Density', start: 'loose', options: levels } }}
			/>
			<ApiTable api={api} />
		</>
	)
}
