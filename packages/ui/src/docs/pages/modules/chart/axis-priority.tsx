import { BarChart } from 'ui/modules/chart'
import { sources } from './data.ts'

// A short horizontal chart has room for the labels of one axis only. By
// default the values keep their labels; `priority: 'x'` keeps the names.
// A height of 120 px gives the bars no room for both.
export default function AxisPriority() {
	return (
		<BarChart
			aria-label="Visits by source"
			data={sources}
			series={[{ xKey: 'source', yKey: 'visits', yName: 'Visits' }]}
			orientation="horizontal"
			height={120}
			axes={{ priority: 'x' }}
		/>
	)
}
