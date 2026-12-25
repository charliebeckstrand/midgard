import { useState } from 'react'
import type { ChartSeriesColor } from 'ui/modules/chart'
import { LineChart } from 'ui/modules/chart'
import { months } from './data.ts'

// A drag across the months selects them, and so does Shift with an arrow and
// then Enter. A click selects one month, and a second click clears it.
export default function SelectARange({ color }: { color: ChartSeriesColor }) {
	const [selected, setSelected] = useState<readonly string[]>([])

	return (
		<LineChart
			aria-label="Revenue by month"
			title="Revenue"
			subtitle={selected.length > 0 ? `Value: ${selected.join(', ')}` : 'Value: Empty'}
			data={months}
			series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
			selectedCategories={selected}
			onCategoryRangeSelect={setSelected}
			selection={{ color }}
			onCategoryClick={(month) =>
				setSelected((prev) => (prev.length === 1 && prev[0] === month ? [] : [month]))
			}
		/>
	)
}
