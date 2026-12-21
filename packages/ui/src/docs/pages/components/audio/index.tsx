import api from 'virtual:docs/api/components/audio'
import { ApiTable, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import AudioPlayground from './playground.tsx'

export default function AudioPage() {
	return (
		<>
			<ExamplePlayground of={AudioPlayground} api={api} />
			<ExampleState of={AudioPlayground} state="disabled" />
			<ApiTable api={api} />
		</>
	)
}
