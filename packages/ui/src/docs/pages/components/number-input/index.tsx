import api from 'virtual:docs/api/components/number-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DecimalStep from './decimal-step.tsx'
import Disabled from './disabled.tsx'
import NumberInputPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'
import Width from './width.tsx'
import WithPrefix from './with-prefix.tsx'

export default function NumberInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={NumberInputPlayground} api={api} />
			<Example of={DecimalStep} />
			<Example of={WithPrefix} />
			<Example of={Width} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
