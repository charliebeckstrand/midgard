import api from 'virtual:docs/api/components/icon'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import CustomSize from './custom-size.tsx'
import Mirror from './mirror.tsx'
import IconPlayground from './playground.tsx'

export default function IconPage() {
	return (
		<>
			<ExamplePlayground of={IconPlayground} api={api} omit={['mirror']} />
			<Example of={CustomSize} />
			<Example of={Mirror} />
			<ApiTable api={api} />
		</>
	)
}
