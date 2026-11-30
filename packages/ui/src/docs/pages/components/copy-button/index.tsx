import api from 'virtual:docs/api/components/copy-button'
import { ApiTable, Example, ExamplePlayground, ExampleState } from '../../../kit/index.ts'
import CustomIcon from './custom-icon.tsx'
import CopyButtonPlayground from './playground.tsx'

export default function CopyButtonPage() {
	return (
		<>
			<ExamplePlayground of={CopyButtonPlayground} api={api} />
			<Example of={CustomIcon} />
			<ExampleState of={CopyButtonPlayground} state="disabled" />
			<ApiTable api={api} />
		</>
	)
}
