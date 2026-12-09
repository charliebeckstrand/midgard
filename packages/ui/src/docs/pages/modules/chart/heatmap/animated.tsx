import { useMemo } from 'react'
import { HeatmapChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { useDateFormat } from 'ui/providers/locale'
import { activity, greens } from '../data.ts'

export default function Animated() {
	const { formatNumber } = useIntl()

	// The text of a time waits for hydration (`useDateFormat`). Until then, each
	// column label is empty, so the server paints no text that hydration changes.
	const hourFormat = useDateFormat({ hour: 'numeric' })

	// The data holds each hour as a number, so the hours read in order and can
	// show every nth label. The axis writes each hour in the form of the reader.
	const axes = useMemo(
		() => ({
			x: {
				format: (hour: unknown) => hourFormat?.format(new Date(2026, 0, 1, Number(hour))) ?? '',
			},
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
			animate
		/>
	)
}
