import api from 'virtual:docs/api/primitives/mark'
import { ApiTable, Example } from '../../../kit/index.ts'
import Travel from './travel.tsx'

export default function MarkPage() {
	return (
		<>
			<Example of={Travel} controls={{ animate: { label: 'Animate', start: true } }} />
			<ApiTable api={api} />
		</>
	)
}
