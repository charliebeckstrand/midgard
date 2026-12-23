import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	api: 'primitives/touch',
	examples: [
		{
			file: 'hit-areas',
			controls: {
				pointer: {
					label: 'Pointer',
					start: 'fine',
					options: [
						{ value: 'fine', label: 'Fine' },
						{ value: 'coarse', label: 'Coarse' },
					],
				},
			},
		},
	],
} satisfies PageSource
