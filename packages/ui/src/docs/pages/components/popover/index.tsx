import api from 'virtual:docs/api/components/popover'
import { ApiTable, Example, Playground } from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Glass from './glass.tsx'
import PopoverPlayground from './playground.tsx'
import WithForm from './with-form.tsx'

export default function PopoverPage() {
	return (
		<>
			<Playground of={PopoverPlayground} api={api} omit={['open']} />
			<Example of={WithForm} />
			<Example of={Controlled} />
			<Example of={Glass} />
			<ApiTable api={api} />
		</>
	)
}
