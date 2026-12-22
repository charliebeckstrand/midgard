import api from 'virtual:docs/api/components/color'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CustomSwatches from './custom-swatches.tsx'
import InlinePanel from './inline-panel.tsx'
import ObjectValue from './object-value.tsx'
import ColorPlayground from './playground.tsx'

export default function ColorPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={ColorPlayground} api={api} component="ColorPicker" omit={['format']} />
			<Example of={InlinePanel} />
			<Example of={CustomSwatches} />
			<Example of={ObjectValue} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={ColorPlayground} component="ColorPicker" state="disabled" />
			<ExampleState of={ColorPlayground} component="ColorPicker" state="readOnly" />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
