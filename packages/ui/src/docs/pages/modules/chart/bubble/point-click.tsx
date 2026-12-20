import { useState } from 'react'
import { BubbleChart } from 'ui/modules/chart'
import type { Stop } from '../data.ts'
import { stops } from '../data.ts'

// A click, a tap, or Enter on a bubble reports its point: the index of its
// series and of its row in the data. The subtitle names the stop of the row.
export default function PointClick() {
	const [last, setLast] = useState<Stop>()

	return (
		<BubbleChart
			aria-label="Dwell time by stop distance and weight"
			title="Stops"
			subtitle={
				last ? `Last result: Distance ${last.distance}, dwell ${last.dwell}` : 'Last result: None'
			}
			data={stops}
			series={[
				{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', sizeName: 'Weight', yName: 'Dwell' },
			]}
			onPointClick={(at) => setLast(stops[at.datum])}
		/>
	)
}
