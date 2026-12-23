import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	// An action takes `active`, and the button of the playground is a toggle.
	playground: { omit: ['active'] },
	examples: ['actions', 'theme-toggle', 'mute-toggle', 'held-toggle', 'as-link', 'flush'],
} satisfies PageSource
