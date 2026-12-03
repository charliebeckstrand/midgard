import api from 'virtual:docs/api/components/stepper'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DisabledStep from './disabled-step.tsx'
import InvalidStep from './invalid-step.tsx'
import StepperPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import WithContentPanels from './with-content-panels.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function StepperPage() {
	return (
		<>
			<ExamplePlayground of={StepperPlayground} api={api} omit={['mount']} />
			<Example of={WithContentPanels} />
			<Example of={WithDescriptions} />
			<Example of={InvalidStep} />
			<ExampleControlled of={Controlled} />
			<Example of={DisabledStep} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
