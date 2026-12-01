import api from 'virtual:docs/api/primitives/intl'
import { ApiTable, Example } from '../../../kit/index.ts'
import ServerModule from './server-module.tsx'
import TranslateMessages from './translate-messages.tsx'

// Each option shows the name of its language in that language, so it has the
// `lang` of that language.
const languages = [
	{ locale: 'en', name: 'English' },
	{ locale: 'es', name: 'Español' },
	{ locale: 'de', name: 'Deutsch' },
].map(({ locale, name }) => ({ value: locale, label: name, lang: locale }))

export default function IntlPage() {
	return (
		<>
			<Example
				of={TranslateMessages}
				controls={{ locale: { label: 'Language', start: 'en', options: languages } }}
			/>
			<Example of={ServerModule} />
			<ApiTable api={api} />
		</>
	)
}
