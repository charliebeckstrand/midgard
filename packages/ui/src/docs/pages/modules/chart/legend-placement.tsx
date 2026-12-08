import type { ChartLegendPlacement } from 'ui/modules/chart'
import { BarChart } from 'ui/modules/chart'
import { months } from './data.ts'

export default function LegendPlacement({ placement }: { placement: ChartLegendPlacement }) {
	return (
		<BarChart
			aria-label="Revenue and costs by month"
			data={months}
			series={[
				{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' },
				{ xKey: 'month', yKey: 'costs', yName: 'Costs' },
			]}
			aspectRatio={16 / 9}
			legend={placement}
		/>
	)
}
