import { useState } from 'react'
import { HeatmapChart } from 'ui/modules/chart'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { activity, greens } from '../data.ts'

type Cell = { x: string; y: string }

// A click, a tap, or Enter on a cell selects it, and a second press clears it.
export default function SelectACell() {
	const [selected, setSelected] = useState<Cell | null>(null)

	return (
		<Stack gap="md">
			<Text>Value: {selected ? `${selected.y}, ${selected.x}` : 'Empty'}</Text>
			<HeatmapChart
				aria-label="Orders by weekday and hour"
				data={activity}
				series={[
					{
						xKey: 'hour',
						yKey: 'day',
						colorKey: 'orders',
						colorRange: greens,
						colorName: 'Orders',
					},
				]}
				selectedCell={selected}
				onCellClick={(cell) =>
					setSelected((prev) => (prev?.x === cell.x && prev.y === cell.y ? null : cell))
				}
			/>
		</Stack>
	)
}
