import api from 'virtual:docs/api/components/currency-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CurrencyAndLocale from './currency-and-locale.tsx'
import CustomPrecision from './custom-precision.tsx'
import Disabled from './disabled.tsx'
import NoFractionDigits from './no-fraction-digits.tsx'
import CurrencyInputPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import Validation from './validation.tsx'

export default function CurrencyInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={CurrencyInputPlayground} api={api} />
			<Example of={CurrencyAndLocale} />
			<Example of={NoFractionDigits} />
			<Example of={CustomPrecision} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
