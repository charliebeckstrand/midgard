import api from 'virtual:docs/api/components/stat'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import DashboardGrid from './dashboard-grid.tsx'
import StatPlayground from './playground.tsx'
import Trend from './trend.tsx'
import WithDeltaAndDescription from './with-delta-and-description.tsx'

export default function StatPage() {
	return (
		<>
			<ExamplePlayground of={StatPlayground} api={api} component="StatValue" />
			<Example of={Trend} />
			<Example of={WithDeltaAndDescription} />
			<Example of={DashboardGrid} box="surface" />
			<ApiTable api={api} />
		</>
	)
}
