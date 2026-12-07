import api from 'virtual:docs/api/components/radio'
import {
	ApiTable,
	Example,
	ExampleControlled,
	ExamplePlayground,
	ExampleState,
} from '../../../kit/index.ts'
import CardColumns from './card-columns.tsx'
import Cards from './cards.tsx'
import Controlled from './controlled.tsx'
import DisabledOption from './disabled-option.tsx'
import RadioPlayground from './playground.tsx'
import SeparatedCards from './separated-cards.tsx'
import WithDescriptions from './with-descriptions.tsx'

export default function RadioPage() {
	return (
		<>
			<ExamplePlayground of={RadioPlayground} api={api} />
			<Example of={WithDescriptions} />
			<Example of={Cards} />
			<Example of={SeparatedCards} />
			<Example of={CardColumns} />
			<ExampleControlled of={Controlled} />
			<ExampleState of={RadioPlayground} state="disabled" />
			<Example of={DisabledOption} />
			<ExampleState of={RadioPlayground} state="readOnly" />
			<ApiTable api={api} />
		</>
	)
}
