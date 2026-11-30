import api from 'virtual:docs/api/components/shiny-text'
import { ApiTable, Example, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import Direction from './direction.tsx'
import ShinyTextPlayground from './playground.tsx'
import Speed from './speed.tsx'
import Spread from './spread.tsx'

export default function ShinyTextPage() {
	return (
		<>
			<ExamplePlayground of={ShinyTextPlayground} api={api} />
			<Example of={Speed} />
			<Example of={Direction} />
			<Example of={Spread} />
			<ExampleState of={ShinyTextPlayground} state="disabled" />
			<ApiTable api={api} />
		</>
	)
}
