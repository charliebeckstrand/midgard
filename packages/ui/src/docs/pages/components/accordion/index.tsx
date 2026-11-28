import api from 'virtual:docs/api/components/accordion'
import { ApiTable, Example, Playground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DisabledItem from './disabled-item.tsx'
import Multiple from './multiple.tsx'
import AccordionPlayground from './playground.tsx'

export default function AccordionPage() {
	return (
		<>
			<Playground of={AccordionPlayground} api={api} omit={['multiple', 'mount']} />
			<Example of={Multiple} />
			<Example of={Controlled} />
			<Example of={DisabledItem} />
			<ApiTable api={api} />
		</>
	)
}
