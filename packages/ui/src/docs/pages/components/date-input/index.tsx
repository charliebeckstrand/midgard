import api from 'virtual:docs/api/components/date-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import InvalidMessage from './invalid-message.tsx'
import MinAndMax from './min-and-max.tsx'
import DateInputPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'

export default function DateInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={DateInputPlayground} api={api} />
			<Example of={MinAndMax} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={InvalidMessage} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
