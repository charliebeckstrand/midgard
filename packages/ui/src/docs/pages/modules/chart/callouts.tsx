import { ArrowDown, ArrowUp } from 'lucide-react'
import { BarChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { team } from './data.ts'

export default function Callouts() {
	const { formatNumber } = useIntl()

	return (
		<BarChart
			aria-label="Items completed by each member of the team against a target"
			data={team}
			series={[{ xKey: 'member', yKey: 'completed', yName: 'Completed' }]}
			axes={{ y: { max: 100, format: (value) => formatNumber(value / 100, { style: 'percent' }) } }}
			references={[
				{ value: 70, label: 'Target' },
				{
					category: 'Priya',
					label: formatNumber(0.12, { style: 'percent' }),
					description: 'Up 12% on last week',
					mark: 'callout',
					icon: ArrowUp,
					color: 'green',
				},
				{
					category: 'Maya',
					label: formatNumber(0.08, { style: 'percent' }),
					description: 'Down 8% on last week',
					mark: 'callout',
					icon: ArrowDown,
					variant: 'soft',
					color: 'red',
				},
			]}
			labels={{ references: true }}
			track
			thick
		/>
	)
}
