import api from 'virtual:docs/api/components/highlight'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import HighlightPlayground from './playground.tsx'

export default function HighlightPage() {
	return (
		<>
			<ExamplePlayground of={HighlightPlayground} api={api} />
			<ApiTable api={api} />
		</>
	)
}
