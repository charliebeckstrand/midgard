import api from 'virtual:docs/api/components/textarea'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import MaxHeight from './max-height.tsx'
import TextareaPlayground from './playground.tsx'
import Validation from './validation.tsx'
import WithActions from './with-actions.tsx'

export default function TextareaPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={TextareaPlayground} api={api} />
			<Example of={WithActions} />
			<Example of={MaxHeight} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={TextareaPlayground} state="disabled" />
			<ExampleState of={TextareaPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
