import api from 'virtual:docs/api/components/progress'
import { Example, ExamplePlayground } from '../../../../kit/index.ts'
import Color from './color.tsx'
import ProgressGaugePlayground from './playground.tsx'
import Size from './size.tsx'
import Steps from './steps.tsx'

export default function GaugeTab() {
	return (
		<>
			<ExamplePlayground of={ProgressGaugePlayground} api={api} free={{ value: 60 }} />
			<Example of={Color} />
			<Example of={Size} />
			<Example of={Steps} />
		</>
	)
}
