import api from 'virtual:docs/api/components/password-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import PasswordInputPlayground from './playground.tsx'
import Validation from './validation.tsx'
import WithPrefix from './with-prefix.tsx'

export default function PasswordInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={PasswordInputPlayground}
				api={api}
				values={{ clearable: [false, true] }}
			/>
			<Example of={WithPrefix} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={PasswordInputPlayground} state="disabled" />
			<ExampleState of={PasswordInputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
