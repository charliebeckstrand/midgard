import api from 'virtual:docs/api/components/card'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import CardTitleSize from './card-title-size.tsx'
import CardPlayground from './playground.tsx'
import WithHeaderAndFooter from './with-header-and-footer.tsx'

export default function CardPage() {
	return (
		<>
			<ExamplePlayground of={CardPlayground} api={api} />
			<Example of={CardTitleSize} />
			<Example of={WithHeaderAndFooter} />
			<ApiTable api={api} />
		</>
	)
}
