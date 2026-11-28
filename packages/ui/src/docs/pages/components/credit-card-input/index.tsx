import api from 'virtual:docs/api/components/credit-card-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import BrandDetection from './brand-detection.tsx'
import CardDetails from './card-details.tsx'
import Controlled from './controlled.tsx'
import Disabled from './disabled.tsx'
import CreditCardInputPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'

export default function CreditCardInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={CreditCardInputPlayground} api={api} />
			<Example of={BrandDetection} />
			<Example of={CardDetails} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
