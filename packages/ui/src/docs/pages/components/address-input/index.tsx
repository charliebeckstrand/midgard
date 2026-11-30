import api from 'virtual:docs/api/components/address-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
	FrameDefaults,
} from '../../../kit/index.ts'
import BusinessSearch from './business-search.tsx'
import Controlled from './controlled.tsx'
import Coordinates from './coordinates.tsx'
import CustomProvider from './custom-provider.tsx'
import AddressInputPlayground from './playground.tsx'
import SuggestionsOnFocus from './suggestions-on-focus.tsx'
import Validation from './validation.tsx'

export default function AddressInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={AddressInputPlayground}
				api={api}
				ranges={{ debounce: { step: 100 }, minQueryLength: { min: 1 } }}
				values={{ clearable: [false, true] }}
			/>
			<Example of={CustomProvider} />
			<Example of={Coordinates} />
			<Example of={SuggestionsOnFocus} />
			<Example of={BusinessSearch} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={AddressInputPlayground} state="disabled" />
			<ExampleState of={AddressInputPlayground} state="readOnly" />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
