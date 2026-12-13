import { LineChart } from 'ui/modules/chart'
import { funnel } from '../data.ts'

// A log axis spaces the ticks by order of magnitude, so the signups in the
// tens read beside the views in the thousands.
export default function LogScale() {
	return (
		<LineChart
			aria-label="Views and signups by month"
			data={funnel}
			series={[
				{ xKey: 'month', yKey: 'views', yName: 'Views' },
				{ xKey: 'month', yKey: 'signups', yName: 'Signups' },
			]}
			axes={{ y: { scale: 'log' } }}
		/>
	)
}
