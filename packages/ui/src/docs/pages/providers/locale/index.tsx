import api from 'virtual:docs/api/providers/locale'
import { ApiTable, Example, ExamplePlayground } from '../../../kit/index.ts'
import LocalePlayground from './playground.tsx'
import SwitchLocales from './switch-locales.tsx'

export default function LocaleProviderPage() {
	return (
		<>
			<ExamplePlayground of={LocalePlayground} api={api} />
			<Example of={SwitchLocales} />
			<ApiTable api={api} />
		</>
	)
}
