import api from 'virtual:docs/api/components/shiny-text'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Direction from './direction.tsx'
import ShinyTextPlayground from './playground.tsx'

export default function ShinyTextPage() {
	return (
		<>
			<ExamplePlayground of={ShinyTextPlayground} api={api} />
			<Example of={Direction} />
			<ApiTable api={api} />
		</>
	)
}
