import api from 'virtual:docs/api/components/tooltip'
import { ApiTable, Example, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import Delay from './delay.tsx'
import HeldOpen from './held-open.tsx'
import InAGroup from './in-a-group.tsx'
import InteractiveContent from './interactive-content.tsx'
import TooltipPlayground from './playground.tsx'
import TooltipProp from './tooltip-prop.tsx'

export default function TooltipPage() {
	return (
		<>
			<ExamplePlayground of={TooltipPlayground} api={api} omit={['open']} />
			<Example of={TooltipProp} />
			<Example of={InteractiveContent} />
			<Example of={Delay} />
			<Example of={InAGroup} />
			<Example of={HeldOpen} />
			<ExampleState of={TooltipPlayground} state="disabled" />
			<ApiTable api={api} />
		</>
	)
}
