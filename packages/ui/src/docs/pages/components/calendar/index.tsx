import api from 'virtual:docs/api/components/calendar'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import DisabledDays from './disabled-days.tsx'
import Locale from './locale.tsx'
import MinAndMax from './min-and-max.tsx'
import CalendarPlayground from './playground.tsx'
import Range from './range.tsx'
import ReadOnly from './read-only.tsx'

export default function CalendarPage() {
	return (
		<>
			<ExamplePlayground of={CalendarPlayground} api={api} omit={['multiselectable']} />
			<Example of={MinAndMax} />
			<Example of={Range} />
			<Example of={Locale} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={DisabledDays} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
