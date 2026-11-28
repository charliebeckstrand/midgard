import api from 'virtual:docs/api/components/heading'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import HeadingPlayground from './playground.tsx'

export default function HeadingPage() {
	return (
		<>
			<ExamplePlayground of={HeadingPlayground} api={api} start={{ level: 2 }} />
			<ApiTable api={api} />
		</>
	)
}
