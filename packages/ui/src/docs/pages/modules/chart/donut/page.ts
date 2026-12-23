import type { PageSource } from '../../../../plugin/page-source.ts'

export default {
	// A donut is as tall as it is wide. A fixed start width makes sure
	// that it does not fill a wide screen.
	startWidth: '40rem',
	examples: ['basic', 'center-content', 'texture', { file: 'animated', remount: 'replay' }],
} satisfies PageSource
