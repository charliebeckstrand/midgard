import { LineChart } from 'ui/modules/chart'
import { months } from '../data.ts'

export default function ReferenceLabels() {
	return (
		<LineChart
			aria-label="Revenue by month against a target"
			data={months}
			series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
			points
			references={[{ value: 58, label: 'Target', color: 'green' }]}
			labels={{ references: true }}
		/>
	)
}
