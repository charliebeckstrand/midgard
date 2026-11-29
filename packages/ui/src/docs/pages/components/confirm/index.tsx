import api from 'virtual:docs/api/components/confirm'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import AskWithAHook from './ask-with-a-hook.tsx'
import CancelOrClose from './cancel-or-close.tsx'
import ConfirmPlayground from './playground.tsx'
import WithBodyContent from './with-body-content.tsx'

export default function ConfirmPage() {
	return (
		<>
			<ExamplePlayground of={ConfirmPlayground} api={api} omit={['open']} />
			<Example of={WithBodyContent} />
			<Example of={CancelOrClose} />
			<Example of={AskWithAHook} />
			<ApiTable api={api} />
		</>
	)
}
