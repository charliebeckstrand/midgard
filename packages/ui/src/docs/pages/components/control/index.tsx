import api from 'virtual:docs/api/components/control'
import {
	ApiTable,
	Example,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import NestedFields from './nested-fields.tsx'
import ControlPlayground from './playground.tsx'
import Required from './required.tsx'

export default function ControlPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={ControlPlayground} api={api} omit={['required']} />
			<Example of={Required} />
			<Example of={NestedFields} />
			<ExampleState of={ControlPlayground} state="disabled" />
			<ExampleState of={ControlPlayground} state="readOnly" />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
