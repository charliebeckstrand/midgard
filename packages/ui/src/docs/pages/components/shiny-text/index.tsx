import api from 'virtual:docs/api/components/shiny-text'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Direction from './direction.tsx'
import Duration from './duration.tsx'
import ShinyTextPlayground from './playground.tsx'
import Spread from './spread.tsx'

export default function ShinyTextPage() {
	return (
		<>
			<ExamplePlayground of={ShinyTextPlayground} api={api} />
			<Example of={Duration} />
			<Example of={Direction} />
			<Example of={Spread} />
			<ApiTable api={api} />
		</>
	)
}
