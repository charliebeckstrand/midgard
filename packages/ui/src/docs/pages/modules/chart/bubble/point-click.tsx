import { useState } from 'react'
import { BubbleChart } from 'ui/modules/chart'
import { stops } from '../data.ts'

// A click, a tap, or Enter on a bubble reports its point: the index of its
// series and of its row in the data.
export default function PointClick() {
	const [last, setLast] = useState<number | null>(null)

	return (
		<BubbleChart
			aria-label="Dwell time by stop distance and weight"
			title="Stops"
			subtitle={last === null ? 'Value: Empty' : `Value: ${stops[last]?.distance}`}
			data={stops}
			series={[
				{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', sizeName: 'Weight', yName: 'Dwell' },
			]}
			onPointClick={(at) => setLast(at.datum)}
		/>
	)
}
