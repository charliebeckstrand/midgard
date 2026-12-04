import api from 'virtual:docs/api/primitives/mark'
import { ApiTable, Example } from '../../../kit/index.ts'
import Focus from './focus.tsx'
import LayoutShift from './layout-shift.tsx'
import Shapes from './shapes.tsx'
import Travel from './travel.tsx'

export default function MarkPage() {
	return (
		<>
			<Example of={Travel} controls={{ animate: { label: 'Animate', start: true } }} />
			<Example of={Shapes} />
			<Example of={Focus} />
			<Example of={LayoutShift} controls={{ notice: { label: 'Notice', start: false } }} />
			<ApiTable api={api} />
		</>
	)
}
