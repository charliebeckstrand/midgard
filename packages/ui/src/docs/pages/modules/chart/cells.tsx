import { BarChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { sales } from './data.ts'

export default function Cells() {
	const { formatNumber } = useIntl()

	return (
		<BarChart
			aria-label="Sales by month"
			data={sales}
			series={[{ xKey: 'month', yKey: 'sales', yName: 'Sales' }]}
			axes={{
				y: {
					format: (value) =>
						formatNumber(value, { style: 'currency', currency: 'USD', notation: 'compact' }),
				},
			}}
			cells
			track
		/>
	)
}
