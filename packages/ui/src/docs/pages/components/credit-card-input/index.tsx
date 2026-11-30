import api from 'virtual:docs/api/components/credit-card-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import BrandDetection from './brand-detection.tsx'
import CardDetails from './card-details.tsx'
import Controlled from './controlled.tsx'
import CreditCardInputPlayground from './playground.tsx'
import Validation from './validation.tsx'

export default function CreditCardInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={CreditCardInputPlayground}
				api={api}
				values={{ clearable: [false, true] }}
			/>
			<Example of={BrandDetection} />
			<Example of={CardDetails} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={CreditCardInputPlayground} state="disabled" />
			<ExampleState of={CreditCardInputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
