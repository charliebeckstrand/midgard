import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	// A message spans the row of a transcript, so each frame fills the width. The
	// bubble of each speaker then takes its side.
	box: 'surface',
	tabs: [
		'Message',
		'Transcript',
		'Conversation',
		'Embeds',
		'Citations',
		'Scope',
		'Steps',
		'Actions',
		'Activity',
		'List',
		'Prompt',
	],
	examples: ['timestamped', 'with-actions', 'with-context-menu'],
} satisfies PageSource
