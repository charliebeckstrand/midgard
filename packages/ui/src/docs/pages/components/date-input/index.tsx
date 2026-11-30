import api from 'virtual:docs/api/components/date-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import InvalidMessage from './invalid-message.tsx'
import MinAndMax from './min-and-max.tsx'
import DateInputPlayground from './playground.tsx'

export default function DateInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={DateInputPlayground} api={api} values={{ clearable: [false, true] }} />
			<Example of={MinAndMax} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={DateInputPlayground} state="disabled" />
			<ExampleState of={DateInputPlayground} state="readOnly" />
			<Example of={InvalidMessage} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
