import { useState } from 'react'
import { ScatterChart } from 'ui/modules/chart'
import { stops } from '../data.ts'

const SERIES = [
	{ xKey: 'distance', yKey: 'dwell', yName: 'Dwell' },
	{ xKey: 'distance', yKey: 'handling', yName: 'Handling' },
] as const

type Point = { series: number; datum: number }

// A click, a tap, or Enter on a point toggles it in the selection. The other
// points recede while a selection is held.
export default function SelectPoints() {
	const [selected, setSelected] = useState<Point[]>([])

	const names = selected.map(
		(point) => `${SERIES[point.series]?.yName}, ${stops[point.datum]?.distance}`,
	)

	return (
		<ScatterChart
			aria-label="Dwell and handling time by stop distance"
			title="Stops"
			subtitle={names.length > 0 ? `Value: ${names.join('; ')}` : 'Value: Empty'}
			data={stops}
			series={[...SERIES]}
			selectedPoints={selected}
			onPointClick={(at) =>
				setSelected((prev) =>
					prev.some((point) => point.series === at.series && point.datum === at.datum)
						? prev.filter((point) => point.series !== at.series || point.datum !== at.datum)
						: [...prev, at],
				)
			}
		/>
	)
}
