import api from 'virtual:docs/api/components/shiny-text'
import { ApiTable, Example, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import Colors from './colors.tsx'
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
			<Example of={Colors} />
			<Example of={Spread} />
			<ExampleState of={ShinyTextPlayground} state="disabled" />
			<ApiTable api={api} />
		</>
	)
}
