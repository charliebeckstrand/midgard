import api from 'virtual:docs/api/components/popover'
import { ApiTable, Example, ExampleControlled, ExamplePlayground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import PopoverPlayground from './playground.tsx'
import WithForm from './with-form.tsx'

export default function PopoverPage() {
	return (
		<>
			<ExamplePlayground of={PopoverPlayground} api={api} omit={['open']} />
			<Example of={WithForm} />
			<ExampleControlled of={Controlled} />
			<ApiTable api={api} />
		</>
	)
}
