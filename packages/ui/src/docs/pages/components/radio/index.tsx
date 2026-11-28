import api from 'virtual:docs/api/components/radio'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DisabledOption from './disabled-option.tsx'
import RadioPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function RadioPage() {
	return (
		<>
			<ExamplePlayground of={RadioPlayground} api={api} />
			<Example of={WithDescriptions} />
			<ExampleControlled of={Controlled} />
			<Example of={DisabledOption} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
