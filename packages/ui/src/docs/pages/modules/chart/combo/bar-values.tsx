import { ComboChart } from 'ui/modules/chart'
import { months } from '../data.ts'

// Each bar shows its value. The values sit inside the bars where they fit,
// else past their ends.
export default function BarValues() {
	return (
		<ComboChart
			aria-label="Revenue and margin by month"
			data={months}
			series={[
				{ type: 'bar', xKey: 'month', yKey: 'revenue', yName: 'Revenue' },
				{ type: 'line', xKey: 'month', yKey: 'margin', yName: 'Margin' },
			]}
			labels={{ values: true }}
		/>
	)
}
