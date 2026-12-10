import { defineMessages } from '../../primitives/intl/intl-messages'

/**
 * The messages of the copy button: its name before a copy, and the words that
 * the button and the announcer give after a copy and after a failed copy.
 *
 * @internal
 */
export const copyButtonMessages = defineMessages({
	copy: {
		id: 'ui.copyButton.copy',
		defaultMessage: 'Copy to clipboard',
		description: 'The name of a button that copies a value to the clipboard.',
	},
	copied: {
		id: 'ui.copyButton.copied',
		defaultMessage: 'Copied',
		description: 'The name of the copy button, and the announcement, after a copy succeeds.',
	},
	failed: {
		id: 'ui.copyButton.failed',
		defaultMessage: 'Copy failed',
		description:
			'The name of the copy button, and the announcement, after the browser refuses to write to the clipboard.',
	},
})
