import api from 'virtual:docs/api/components/switch'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import SwitchPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import ThreePositions from './three-positions.tsx'
import WithDescription from './with-description.tsx'

export default function SwitchPage() {
	return (
		<>
			<ExamplePlayground of={SwitchPlayground} api={api} />
			<Example of={WithDescription} />
			<Example of={ThreePositions} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</>
	)
}
