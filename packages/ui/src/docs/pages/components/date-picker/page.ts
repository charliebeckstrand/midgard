import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { omit: ['truncate'], values: { clearable: [false, true] } },
	examples: [
		'typed-input',
		'range',
		'typed-range',
		'with-prefix',
		'relative-ranges',
		'multiple-ranges',
		'ranges-as-text',
		'footer-buttons',
		'server-text',
	],
} satisfies PageSource
