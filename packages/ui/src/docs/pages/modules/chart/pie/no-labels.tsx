import { PieChart } from 'ui/modules/chart'
import { sources } from '../data.ts'

export default function NoLabels() {
	return (
		<PieChart
			aria-label="Traffic by source"
			data={sources}
			series={[{ xKey: 'source', yKey: 'visits', yName: 'Visits' }]}
		/>
	)
}
