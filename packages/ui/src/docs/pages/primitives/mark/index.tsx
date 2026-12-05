import api from 'virtual:docs/api/primitives/mark'
import { ApiTable, Example } from '../../../kit/index.ts'
import Shapes from './shapes.tsx'
import Travel from './travel.tsx'

export default function MarkPage() {
	return (
		<>
			<Example of={Travel} controls={{ animate: { label: 'Animate', start: true } }} />
			<Example of={Shapes} />
			<ApiTable api={api} />
		</>
	)
}
