import api from 'virtual:docs/api/structure/stack'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import Column from './column.tsx'
import StackPlayground from './playground.tsx'
import Wrap from './wrap.tsx'

export default function StackPage() {
	return (
		<>
			<ExamplePlayground
				of={StackPlayground}
				api={api}
				omit={['as', 'wrap']}
				start={{ gap: 'sm' }}
			/>
			<Example of={Wrap} />
			<Example of={Column} />
			<ApiTable api={api} />
		</>
	)
}
