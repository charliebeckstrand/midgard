import { useCallback, useMemo, useState } from 'react'
import { HeatmapChart } from 'ui/modules/chart'
import { useIntl } from 'ui/primitives/intl'
import { useDateFormat } from 'ui/providers/locale'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { activity, greens } from '../data.ts'

type Cell = { x: string; y: string }

// A click, a tap, or Enter on a cell selects it, and a second press clears it.
export default function SelectACell() {
	const { formatNumber } = useIntl()

	// The text of a time waits for hydration (`useDateFormat`). Until then, each
	// column label is empty, so the server paints no text that hydration changes.
	const hourFormat = useDateFormat({ hour: 'numeric' })

	const formatHour = useCallback(
		(hour: unknown) => hourFormat?.format(new Date(2026, 0, 1, Number(hour))) ?? '',
		[hourFormat],
	)

	const axes = useMemo(() => ({ x: { format: formatHour } }), [formatHour])

	const [selected, setSelected] = useState<Cell | null>(null)

	return (
		<Stack gap="md">
			<Text>Value: {selected ? `${selected.y}, ${formatHour(selected.x)}` : 'Empty'}</Text>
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
				selectedCell={selected}
				onCellClick={(cell) =>
					setSelected((prev) => (prev?.x === cell.x && prev.y === cell.y ? null : cell))
				}
			/>
		</Stack>
	)
}
