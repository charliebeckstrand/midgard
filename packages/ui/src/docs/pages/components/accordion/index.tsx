import api from 'virtual:docs/api/components/accordion'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DisabledItem from './disabled-item.tsx'
import Multiple from './multiple.tsx'
import AccordionPlayground from './playground.tsx'

export default function AccordionPage() {
	return (
		<>
			<ExamplePlayground of={AccordionPlayground} api={api} omit={['multiple', 'mount']} />
			<Example of={Multiple} />
			<ExampleControlled of={Controlled} />
			<Example of={DisabledItem} />
			<ApiTable api={api} />
		</>
	)
}
