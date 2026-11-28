import api from 'virtual:docs/api/components/slider'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import ClampedRange from './clamped-range.tsx'
import Controlled from './controlled.tsx'
import DecimalStep from './decimal-step.tsx'
import Disabled from './disabled.tsx'
import SliderPlayground from './playground.tsx'
import Range from './range.tsx'
import ReadOnly from './read-only.tsx'

export default function SliderPage() {
	return (
		<>
			<ExamplePlayground of={SliderPlayground} api={api} />
			<Example of={DecimalStep} />
			<Example of={Range} />
			<Example of={ClampedRange} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
