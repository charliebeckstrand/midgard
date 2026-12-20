import api from 'virtual:docs/api/components/loading'
import { Example, ExamplePlayground } from '../../../../kit/index.ts'
import InsideAButton from './inside-a-button.tsx'
import LoadingGridPlayground from './playground.tsx'

export default function GridTab() {
	return (
		<>
			<ExamplePlayground of={LoadingGridPlayground} api={api} />
			<Example of={InsideAButton} />
		</>
	)
}
