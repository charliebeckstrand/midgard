import { BarChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { team } from './data.ts'

export default function ValuesInBars() {
	const { formatNumber } = useIntl()

	return (
		<BarChart
			aria-label="Items completed by each member of the team"
			data={team}
			series={[{ xKey: 'member', yKey: 'completed', yName: 'Completed' }]}
			axes={{ y: { max: 100, format: (value) => formatNumber(value / 100, { style: 'percent' }) } }}
			labels={{ values: true }}
			thick
		/>
	)
}
