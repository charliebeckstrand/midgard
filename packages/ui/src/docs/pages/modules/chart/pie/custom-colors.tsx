import { PieChart } from 'ui/modules/chart'
import { sourceNames, sources } from '../data.ts'

export default function CustomColors() {
	return (
		<PieChart
			aria-label="Traffic by source"
			data={sources}
			series={[{ xKey: 'source', yKey: 'visits', yName: 'Visits' }]}
			colors={{ [sourceNames.search]: '#e11d48', [sourceNames.social]: 'oklch(0.68 0.17 250)' }}
		/>
	)
}
