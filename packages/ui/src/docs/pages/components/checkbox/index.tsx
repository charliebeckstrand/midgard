import api from 'virtual:docs/api/components/checkbox'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import Group from './group.tsx'
import CheckboxPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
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
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
