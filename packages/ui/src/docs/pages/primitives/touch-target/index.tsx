import api from 'virtual:docs/api/primitives/touch'
import { ApiTable, Example } from '../../../kit/index.ts'
import HitAreas from './hit-areas.tsx'

export default function TouchTargetPage() {
	return (
		<>
			<Example
				of={HitAreas}
				controls={{
					pointer: {
						label: 'Pointer',
						start: 'fine',
						options: [
							{ value: 'fine', label: 'Fine' },
							{ value: 'coarse', label: 'Coarse' },
						],
					},
					tile: { label: 'Tile the row', start: false },
				}}
			/>
			<ApiTable api={api} />
		</>
	)
}
