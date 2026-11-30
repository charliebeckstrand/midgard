import api from 'virtual:docs/api/components/checkbox'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import Group from './group.tsx'
import CheckboxPlayground from './playground.tsx'
import SelectAll from './select-all.tsx'
import WithDescription from './with-description.tsx'

export default function CheckboxPage() {
	return (
		<>
			<ExamplePlayground of={CheckboxPlayground} api={api} />
			<Example of={WithDescription} />
			<Example of={Group} />
			<Example of={SelectAll} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<ExampleState of={CheckboxPlayground} state="readOnly" />
			<ApiTable api={api} />
		</>
	)
}
