import api from 'virtual:docs/api/components/loading'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import InsideAButton from './inside-a-button.tsx'
import LoadingPlayground from './playground.tsx'

export default function LoadingPage() {
	return (
		<>
			<ExamplePlayground of={LoadingPlayground} api={api} />
			<Example of={InsideAButton} />
			<ApiTable api={api} />
		</>
	)
}
