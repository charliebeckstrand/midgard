import type { PageSource } from '../../../plugin/page-source.ts'

const levels = [
	{ value: 'loose', label: 'Loose' },
	{ value: 'snug', label: 'Snug' },
	{ value: 'compact', label: 'Compact' },
] as const

export default {
	name: 'DensityProvider',
	playground: { viewport: true, page: true },
	examples: [
		{
			file: 'content-by-step',
			controls: { density: { label: 'Density', start: 'loose', options: levels } },
		},
	],
} satisfies PageSource
