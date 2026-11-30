import api from 'virtual:docs/api/components/sparkline'
import { ApiTable, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import SparklinePlayground from './playground.tsx'

export default function SparklinePage() {
	return (
		<>
			<ExamplePlayground of={SparklinePlayground} api={api} omit={['animate']} />
			<ExampleState of={SparklinePlayground} state="animate" />
			<ApiTable api={api} />
		</>
	)
}
