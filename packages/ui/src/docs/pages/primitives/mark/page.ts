import type { PageSource } from '../../../plugin/page-source.ts'

// A component name is code, so its option shows as code.
const hosts = [
	'Segment',
	'Tabs',
	'Nav',
	'Sidebar',
	'Pagination',
	'Stepper',
	'Calendar',
	'Tree',
	'Switch',
	'SwitchChoice',
	'Radio',
].map((name) => ({ value: name, label: name, code: true }))

export default {
	examples: [
		{
			file: 'components',
			controls: {
				component: { label: 'Component', start: 'Segment', options: hosts },
				slowMotion: { label: 'Slow motion', start: false },
			},
		},
	],
} satisfies PageSource
