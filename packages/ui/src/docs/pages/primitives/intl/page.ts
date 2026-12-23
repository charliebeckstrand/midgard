import type { PageSource } from '../../../plugin/page-source.ts'

// Each option shows the name of its language in that language, so it has the
// `lang` of that language.
const languages = [
	{ locale: 'en', name: 'English' },
	{ locale: 'es', name: 'Español' },
	{ locale: 'de', name: 'Deutsch' },
].map(({ locale, name }) => ({ value: locale, label: name, lang: locale }))

export default {
	examples: [
		{
			file: 'translate-messages',
			controls: { locale: { label: 'Language', start: 'en', options: languages } },
		},
		'server-module',
	],
} satisfies PageSource
