import api from 'virtual:docs/api/structure/spacer'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import BetweenGroups from './between-groups.tsx'
import SpacerPlayground from './playground.tsx'

export default function SpacerPage() {
	return (
		<>
			<ExamplePlayground of={SpacerPlayground} api={api} />
			<Example of={BetweenGroups} />
			<ApiTable api={api} />
		</>
	)
}
