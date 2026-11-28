import api from 'virtual:docs/api/components/date-input'
import { ApiTable, Example, FrameDefaults, Playground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import InvalidMessage from './invalid-message.tsx'
import MinAndMax from './min-and-max.tsx'
import DateInputPlayground from './playground.tsx'

import ReadOnly from './read-only.tsx'

export default function DateInputPage() {
	return (
		<FrameDefaults box="column">
			<Playground of={DateInputPlayground} api={api} />
			<Example of={MinAndMax} />
			<Example of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={InvalidMessage} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
