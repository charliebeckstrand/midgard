import api from 'virtual:docs/api/components/color'
import { ApiTable, Example, FrameDefaults, Playground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CustomSwatches from './custom-swatches.tsx'
import Disabled from './disabled.tsx'
import InlinePanel from './inline-panel.tsx'
import ObjectValue from './object-value.tsx'
import ColorPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'

export default function ColorPage() {
	return (
		<FrameDefaults box="column">
			<Playground of={ColorPlayground} api={api} omit={['format']} />
			<Example of={InlinePanel} />
			<Example of={CustomSwatches} />
			<Example of={ObjectValue} />
			<Example of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
