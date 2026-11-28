import api from 'virtual:docs/api/components/mask-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CustomFormat from './custom-format.tsx'
import Disabled from './disabled.tsx'
import InternationalPhone from './international-phone.tsx'
import MaskInputPlayground from './playground.tsx'
import PostalCode from './postal-code.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'

export default function MaskInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={MaskInputPlayground} api={api} />
			<Example of={InternationalPhone} />
			<Example of={PostalCode} />
			<Example of={CustomFormat} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
