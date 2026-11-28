import api from 'virtual:docs/api/components/pagination'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Links from './links.tsx'
import PaginationPlayground from './playground.tsx'

export default function PaginationPage() {
	return (
		<>
			<ExamplePlayground of={PaginationPlayground} api={api} />
			<Example of={Links} />
			<ApiTable api={api} />
		</>
	)
}
