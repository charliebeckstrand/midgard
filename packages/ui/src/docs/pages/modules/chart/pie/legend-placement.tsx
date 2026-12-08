import type { ChartLegendPlacement } from 'ui/modules/chart'
import { PieChart } from 'ui/modules/chart'
import { sources } from '../data.ts'

export default function LegendPlacement({ placement }: { placement: ChartLegendPlacement }) {
	return (
		<PieChart
			aria-label="Traffic by source"
			data={sources}
			series={[{ xKey: 'source', yKey: 'visits', yName: 'Visits' }]}
			legend={placement}
		/>
	)
}
