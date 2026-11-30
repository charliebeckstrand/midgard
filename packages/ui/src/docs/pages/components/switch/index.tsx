import api from 'virtual:docs/api/components/switch'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import SwitchPlayground from './playground.tsx'
import ThreePositions from './three-positions.tsx'
import WithDescription from './with-description.tsx'

export default function SwitchPage() {
	return (
		<>
			<ExamplePlayground of={SwitchPlayground} api={api} />
			<Example of={WithDescription} />
			<Example of={ThreePositions} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={SwitchPlayground} state="disabled" />
			<ExampleState of={SwitchPlayground} state="readOnly" />
			<ApiTable api={api} />
		</>
	)
}
