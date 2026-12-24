import { defineMessages } from '../../primitives/intl/intl-messages'

/** The text of the parts that protect the unsaved edits of a form. @internal */
export const formMessages = defineMessages({
	discardTitle: {
		id: 'ui.form.discardTitle',
		defaultMessage: 'Discard unsaved changes?',
		description:
			'The title of the dialog that asks before the reader closes a panel or follows a link and loses the edits of a form.',
	},
	keepEditing: {
		id: 'ui.form.keepEditing',
		defaultMessage: 'Keep editing',
		description: 'The button that closes the question about unsaved changes and stays in the form.',
	},
	discard: {
		id: 'ui.form.discard',
		defaultMessage: 'Discard',
		description: 'The button that drops the unsaved changes of a form.',
	},
	restored: {
		id: 'ui.form.restored',
		defaultMessage: 'Your unsaved changes are restored.',
		description:
			'Spoken by a screen reader when a form fills in the edits that the reader had not saved before a refresh.',
	},
})
