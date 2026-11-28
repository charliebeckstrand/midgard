import api from 'virtual:docs/api/components/text'
import { ApiTable, ExamplePlayground } from '../../../kit/index.ts'
import TextPlayground from './playground.tsx'

export default function TextPage() {
	return (
		<>
			<ExamplePlayground of={TextPlayground} api={api} />
			<ApiTable api={api} />
		</>
	)
}
