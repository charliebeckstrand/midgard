import api from 'virtual:docs/api/components/progress'
import { ApiTable, Example, ExamplePlayground, PageTabs } from '../../../kit/index.ts'
import ProgressPlayground from './playground.tsx'
import Segments from './segments.tsx'
import Steps from './steps.tsx'

const TABS = ['Bar', 'Gauge']

export default function ProgressPage() {
	return (
		<>
			<PageTabs tabs={TABS}>
				<ExamplePlayground of={ProgressPlayground} api={api} free={{ value: 60 }} />
				<Example of={Segments} />
				<Example of={Steps} />
			</PageTabs>
			<ApiTable api={api} />
		</>
	)
}
