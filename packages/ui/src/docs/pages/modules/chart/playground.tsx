import type { BarChartProps } from 'ui/modules/chart'
import { BarChart } from 'ui/modules/chart'
import type { Month } from './data.ts'
import { months } from './data.ts'

export default function ChartPlayground(props: BarChartProps<Month>) {
	return (
		<BarChart
			{...props}
			aria-label="Revenue and costs by month"
			data={months}
			series={[
				{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' },
				{ xKey: 'month', yKey: 'costs', yName: 'Costs' },
			]}
		/>
	)
}
