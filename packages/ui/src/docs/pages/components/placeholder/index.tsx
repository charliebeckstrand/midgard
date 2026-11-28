import api from 'virtual:docs/api/components/placeholder'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import PlaceholderPlayground from './playground.tsx'

export default function PlaceholderPage() {
	return (
		<>
			<ExamplePlayground of={PlaceholderPlayground} api={api} omit={['as']} />
			<ApiTable api={api} />
		</>
	)
}
