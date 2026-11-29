import api from 'virtual:docs/api/components/description-list'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import DescriptionListPlayground from './playground.tsx'

export default function DescriptionListPage() {
	return (
		<>
			<ExamplePlayground of={DescriptionListPlayground} api={api} />
			<ApiTable api={api} />
		</>
	)
}
