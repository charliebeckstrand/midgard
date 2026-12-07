import api from 'virtual:docs/api/primitives/mark'
import { ApiTable, Example } from '../../../kit/index.ts'
import Travel from './travel.tsx'
import TwoAxis from './two-axis.tsx'

export default function MarkPage() {
	return (
		<>
			<Example of={Travel} controls={{ slowMotion: { label: 'Slow motion', start: false } }} />
			<Example of={TwoAxis} controls={{ slowMotion: { label: 'Slow motion', start: false } }} />
			<ApiTable api={api} />
		</>
	)
}
