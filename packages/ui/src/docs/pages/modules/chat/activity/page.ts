import type { PageSource } from '../../../../plugin/page-source.ts'

export default {
	examples: [
		'a-run-of-work',
		'parallel-work',
		{ file: 'a-request', remount: 'reset' },
		{ file: 'an-agent-run', remount: 'reset' },
		{ file: 'a-live-run', box: 'content' },
		{ file: 'a-long-run', box: 'content' },
	],
} satisfies PageSource
