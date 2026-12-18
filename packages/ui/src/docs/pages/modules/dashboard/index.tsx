import api from 'virtual:docs/api/modules/dashboard'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import BuildAndSave from './build-and-save.tsx'
import DashboardPlayground from './playground.tsx'
import Query from './query.tsx'
import TileErrors from './tile-errors.tsx'

export default function DashboardPage() {
	return (
		<>
			<ExamplePlayground of={DashboardPlayground} api={api} omit={['columns']} box="surface" />
			<Example of={Query} box="surface" />
			<Example of={BuildAndSave} box="surface" />
			<Example
				of={TileErrors}
				box="surface"
				controls={{ fail: { label: 'Simulate a widget error', start: false } }}
			/>
			<ApiTable api={api} />
		</>
	)
}
