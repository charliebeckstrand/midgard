import type { PageSource } from '../../../../plugin/page-source.ts'
import { legendPlacements } from '../data.ts'

export default {
	// A pie is as tall as it is wide. A fixed start width makes sure that it does
	// not fill a wide screen.
	startWidth: '40rem',
	examples: [
		'no-labels',
		'segment-labels',
		'callout-labels',
		'custom-colors',
		'texture',
		{
			file: 'legend-placement',
			controls: { placement: { label: 'Legend', start: 'right', options: legendPlacements } },
		},
		{ file: 'animated', remount: 'replay' },
	],
} satisfies PageSource
