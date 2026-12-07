import api from 'virtual:docs/api/primitives/mark'
import { ApiTable, Example } from '../../../kit/index.ts'
import Components, { markHosts } from './components.tsx'

// A component name is code, so it is the same in each language.
const hosts = markHosts.map(({ name }) => ({ value: name, label: name, code: true }))

export default function MarkPage() {
	return (
		<>
			<Example
				of={Components}
				controls={{
					component: { label: 'Component', start: 'Segment', options: hosts },
					slowMotion: { label: 'Slow motion', start: false },
				}}
			/>
			<ApiTable api={api} />
		</>
	)
}
