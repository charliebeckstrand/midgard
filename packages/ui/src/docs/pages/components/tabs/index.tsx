import api from 'virtual:docs/api/components/tabs'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Animation from './animation.tsx'
import Controlled from './controlled.tsx'
import DisabledTab from './disabled-tab.tsx'
import KeepPanelState from './keep-panel-state.tsx'
import Overflow from './overflow.tsx'
import TabsPlayground from './playground.tsx'
import Preload from './preload.tsx'
import Stretch from './stretch.tsx'

export default function TabsPage() {
	return (
		<>
			<ExamplePlayground of={TabsPlayground} api={api} />
			<Example of={Animation} />
			<Example of={Stretch} />
			<Example of={Overflow} />
			<Example of={KeepPanelState} />
			<Example of={Preload} />
			<ExampleControlled of={Controlled} />
			<Example of={DisabledTab} />
			<ApiTable api={api} />
		</>
	)
}
