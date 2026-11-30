import api from 'virtual:docs/api/components/slider'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import ClampedRange from './clamped-range.tsx'
import Controlled from './controlled.tsx'
import DecimalStep from './decimal-step.tsx'
import SliderPlayground from './playground.tsx'
import Range from './range.tsx'

export default function SliderPage() {
	return (
		<>
			<ExamplePlayground of={SliderPlayground} api={api} />
			<Example of={DecimalStep} />
			<Example of={Range} />
			<Example of={ClampedRange} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={SliderPlayground} state="disabled" />
			<ExampleState of={SliderPlayground} state="readOnly" />
			<ApiTable api={api} />
		</>
	)
}
