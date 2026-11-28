import api from 'virtual:docs/api/modules/dashboard'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import BuildAndSave from './build-and-save.tsx'
import DashboardPlayground from './playground.tsx'
import Query from './query.tsx'

export default function DashboardPage() {
	return (
		<>
			<ExamplePlayground
				of={DashboardPlayground}
				api={api}
				omit={['columns', 'titleLevel']}
				box="surface"
			/>
			<Example of={Query} box="surface" />
			<Example of={BuildAndSave} box="surface" />
			<ApiTable api={api} />
		</>
	)
}
