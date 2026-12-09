import api from 'virtual:docs/api/components/currency-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import Controlled from './controlled.tsx'
import CurrencyAndLocale from './currency-and-locale.tsx'
import CustomPrecision from './custom-precision.tsx'
import NoFractionDigits from './no-fraction-digits.tsx'
import CurrencyInputPlayground from './playground.tsx'
import ServerText from './server-text.tsx'
import Validation from './validation.tsx'

export default function CurrencyInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={CurrencyInputPlayground}
				api={api}
				values={{ clearable: [false, true] }}
			/>
			<Example of={CurrencyAndLocale} />
			<Example of={NoFractionDigits} />
			<Example of={CustomPrecision} />
			<Example of={ServerText} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={CurrencyInputPlayground} state="disabled" />
			<ExampleState of={CurrencyInputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
