import api from 'virtual:docs/api/components/textarea'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import MaxHeight from './max-height.tsx'
import TextareaPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'
import WithActions from './with-actions.tsx'

export default function TextareaPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={TextareaPlayground} api={api} />
			<Example of={WithActions} />
			<Example of={MaxHeight} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
