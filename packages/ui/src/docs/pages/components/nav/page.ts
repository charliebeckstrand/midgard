import type { PageSource } from '../../../plugin/page-source.ts'

const variants = [
	{ value: 'solid', label: 'Solid' },
	{ value: 'outline', label: 'Outline' },
	{ value: 'plain', label: 'Plain' },
] as const

export default {
	examples: [
		'with-icons',
		'links',
		{
			file: 'nav-bar',
			controls: { variant: { label: 'Variant', start: 'solid', options: variants } },
		},
		'with-content',
	],
} satisfies PageSource
