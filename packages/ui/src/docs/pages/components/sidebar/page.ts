import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	examples: [
		{ file: 'item-size', wrap: 'frame' },
		{ file: 'with-header-and-footer', wrap: ['frame', { height: 'tall' }] },
		{ file: 'sections', wrap: ['frame', { height: 'taller' }] },
		{ file: 'with-suffix-slot', wrap: 'frame' },
		{ file: 'with-actions', wrap: 'frame' },
	],
} satisfies PageSource
