import { PieChart } from 'ui/modules/chart'
import { sources } from '../data.ts'

export default function SegmentLabels() {
	return (
		<PieChart
			aria-label="Traffic by source"
			data={sources}
			series={[{ xKey: 'source', yKey: 'visits', yName: 'Visits' }]}
			labels={{ segment: true }}
		/>
	)
}
