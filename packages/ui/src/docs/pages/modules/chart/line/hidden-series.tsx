import { useState } from 'react'
import { LineChart } from 'ui/modules/chart'
import { months } from '../data.ts'

const SERIES = [
	{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' },
	{ xKey: 'month', yKey: 'margin', yName: 'Margin' },
	{ xKey: 'month', yKey: 'costs', yName: 'Costs' },
] as const

// The page owns the set of hidden series, by the key of each series. The
// legend switches report each change, and the subtitle reads the set.
export default function HiddenSeries() {
	const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set(['costs']))

	const names = SERIES.filter((series) => hidden.has(series.yKey)).map((series) => series.yName)

	return (
		<LineChart
			aria-label="Revenue, margin, and costs by month"
			title="Revenue, margin, and costs"
			subtitle={names.length > 0 ? `Value: ${names.join(', ')}` : 'Value: Empty'}
			data={months}
			series={[...SERIES]}
			hiddenItems={hidden}
			onHiddenItemsChange={setHidden}
		/>
	)
}
