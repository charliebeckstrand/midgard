import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['placement', 'capped'] },
	examples: [
		'icons-and-shortcuts',
		'sections',
		'with-descriptions',
		'submenus',
		'title-and-description',
		'keep-open',
		'checkable-items',
		'right-click',
		'capped',
	],
} satisfies PageSource
