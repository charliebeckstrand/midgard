import api from 'virtual:docs/api/components/copy-button'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import CustomIcon from './custom-icon.tsx'
import CopyButtonPlayground from './playground.tsx'

export default function CopyButtonPage() {
	return (
		<>
			<ExamplePlayground of={CopyButtonPlayground} api={api} />
			<Example of={CustomIcon} />
			<ApiTable api={api} />
		</>
	)
}
