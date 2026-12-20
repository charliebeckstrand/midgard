import api from 'virtual:docs/api/components/loading'
import { ApiTable, Example, ExamplePlayground, PageTabs } from '../../../kit/index.ts'
import InsideAButton from './inside-a-button.tsx'
import LoadingPlayground from './playground.tsx'

const TABS = ['Spinner', 'Dots', 'Grid']

export default function LoadingPage() {
	return (
		<>
			<PageTabs tabs={TABS}>
				<ExamplePlayground of={LoadingPlayground} api={api} />
				<Example of={InsideAButton} />
			</PageTabs>
			<ApiTable api={api} />
		</>
	)
}
