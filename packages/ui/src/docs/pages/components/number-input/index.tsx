import api from 'virtual:docs/api/components/number-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import DecimalStep from './decimal-step.tsx'
import NumberInputPlayground from './playground.tsx'
import Validation from './validation.tsx'
import Width from './width.tsx'
import WithPrefix from './with-prefix.tsx'

export default function NumberInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={NumberInputPlayground}
				api={api}
				values={{ clearable: [false, true] }}
			/>
			<Example of={DecimalStep} />
			<Example of={WithPrefix} />
			<Example of={Width} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={NumberInputPlayground} state="disabled" />
			<ExampleState of={NumberInputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
