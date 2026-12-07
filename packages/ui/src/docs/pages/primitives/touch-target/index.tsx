import api from 'virtual:docs/api/primitives/touch'
import { ApiTable, Example } from '../../../kit/index.ts'
import HitAreas from './hit-areas.tsx'

export default function TouchTargetPage() {
	return (
		<>
			<Example
				of={HitAreas}
				controls={{
					showAreas: { label: 'Show hit areas', start: true },
					coarse: { label: 'Coarse pointer', start: false },
					tile: { label: 'Tile the row', start: false },
				}}
			/>
			<ApiTable api={api} />
		</>
	)
}
