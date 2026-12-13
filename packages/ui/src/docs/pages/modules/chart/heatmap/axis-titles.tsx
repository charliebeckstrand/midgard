import { useMemo } from 'react'
import { HeatmapChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { useDateFormat } from 'ui/providers/locale'
import { activity, greens } from '../data.ts'

// Each axis names what its labels count. A title shows where the chart is
// wide and tall enough for it, past the labels of its axis.
export default function AxisTitles() {
	const { formatNumber } = useIntl()

	const hourFormat = useDateFormat({ hour: 'numeric' })

	const axes = useMemo(
		() => ({
			x: {
				title: 'Hour of the day',
				format: (hour: unknown) => hourFormat?.format(new Date(2026, 0, 1, Number(hour))) ?? '',
			},
			y: { title: 'Weekday' },
		}),
		[hourFormat],
	)

	return (
		<HeatmapChart
			aria-label="Orders by weekday and hour"
			data={activity}
			axes={axes}
			series={[
				{
					xKey: 'hour',
					yKey: 'day',
					colorKey: 'orders',
					colorRange: greens,
					colorName: 'Orders',
				},
			]}
			formatValue={(value) => formatNumber(value, { maximumFractionDigits: 0 })}
		/>
	)
}
