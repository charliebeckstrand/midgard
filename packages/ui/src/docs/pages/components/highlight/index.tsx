import api from 'virtual:docs/api/components/highlight'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import HighlightPlayground from './playground.tsx'
import Speech from './speech.tsx'

export default function HighlightPage() {
	return (
		<>
			<ExamplePlayground of={HighlightPlayground} api={api} />
			<Example of={Speech} />
			<ApiTable api={api} />
		</>
	)
}
