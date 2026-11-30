import api from 'virtual:docs/api/components/input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Clearable from './clearable.tsx'
import Controlled from './controlled.tsx'
import InputPlayground from './playground.tsx'
import Validation from './validation.tsx'
import WithPrefix from './with-prefix.tsx'
import WithSuffix from './with-suffix.tsx'

export default function InputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={InputPlayground} api={api} values={{ clearable: [false, true] }} />
			<Example of={WithPrefix} />
			<Example of={WithSuffix} />
			<Example of={Clearable} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={InputPlayground} state="disabled" />
			<ExampleState of={InputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
