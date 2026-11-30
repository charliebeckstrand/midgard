import api from 'virtual:docs/api/components/mask-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CustomFormat from './custom-format.tsx'
import InternationalPhone from './international-phone.tsx'
import MaskInputPlayground from './playground.tsx'
import PostalCode from './postal-code.tsx'
import Validation from './validation.tsx'

export default function MaskInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={MaskInputPlayground} api={api} values={{ clearable: [false, true] }} />
			<Example of={InternationalPhone} />
			<Example of={PostalCode} />
			<Example of={CustomFormat} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={MaskInputPlayground} state="disabled" />
			<ExampleState of={MaskInputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
