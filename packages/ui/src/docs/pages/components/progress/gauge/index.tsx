import api from 'virtual:docs/api/components/progress'
import { Example, ExamplePlayground } from '../../../../kit/index.ts'
import ProgressGaugePlayground from './playground.tsx'
import Steps from './steps.tsx'

export default function GaugeTab() {
	return (
		<>
			<ExamplePlayground of={ProgressGaugePlayground} api={api} free={{ value: 60 }} />
			<Example of={Steps} />
		</>
	)
}
