import { DonutChart } from 'ui/modules/chart'
import { sources } from '../data.ts'

export default function Texture() {
	return (
		<DonutChart
			aria-label="Traffic by source"
			data={sources}
			series={[{ xKey: 'source', yKey: 'visits', yName: 'Visits' }]}
			texture
		/>
	)
}
