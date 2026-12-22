import { BarChart } from 'ui/modules/chart'
import { Text } from 'ui/text'
import { months } from './data.ts'

export default function TooltipTrigger() {
	return (
		<>
			{/* A touch opens no readout, so the hint is for a mouse alone. */}
			<Text tone="muted" className="pointer-coarse:hidden">
				Click a bar
			</Text>
			<BarChart
				aria-label="Revenue and costs by month"
				data={months}
				series={[
					{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' },
					{ xKey: 'month', yKey: 'costs', yName: 'Costs' },
				]}
				tooltip={{ trigger: 'click' }}
			/>
		</>
	)
}
