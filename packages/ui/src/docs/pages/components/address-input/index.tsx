import api from 'virtual:docs/api/components/address-input'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	FrameDefaults,
} from '../../../kit/index.ts'
import BusinessSearch from './business-search.tsx'
import Controlled from './controlled.tsx'
import Coordinates from './coordinates.tsx'
import CustomProvider from './custom-provider.tsx'
import Disabled from './disabled.tsx'
import AddressInputPlayground from './playground.tsx'
import ReadOnly from './read-only.tsx'
import SuggestionsOnFocus from './suggestions-on-focus.tsx'
import Validation from './validation.tsx'

export default function AddressInputPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground
				of={AddressInputPlayground}
				api={api}
				ranges={{ debounce: { step: 100 }, minQueryLength: { min: 1 } }}
			/>
			<Example of={CustomProvider} />
			<Example of={Coordinates} />
			<Example of={SuggestionsOnFocus} />
			<Example of={BusinessSearch} />
			<ExampleControlled of={Controlled} />
			<Example of={Disabled} />
			<Example of={ReadOnly} />
			<Example of={Validation} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
