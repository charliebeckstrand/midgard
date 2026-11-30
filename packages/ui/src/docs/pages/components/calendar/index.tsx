import api from 'virtual:docs/api/components/calendar'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DisabledDays from './disabled-days.tsx'
import Locale from './locale.tsx'
import MinAndMax from './min-and-max.tsx'
import CalendarPlayground from './playground.tsx'
import Range from './range.tsx'

export default function CalendarPage() {
	return (
		<>
			<ExamplePlayground of={CalendarPlayground} api={api} omit={['multiselectable']} />
			<Example of={MinAndMax} />
			<Example of={Range} />
			<Example of={Locale} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={CalendarPlayground} state="disabled" />
			<Example of={DisabledDays} />
			<ExampleState of={CalendarPlayground} state="readOnly" />
			<ApiTable api={api} />
		</>
	)
}
