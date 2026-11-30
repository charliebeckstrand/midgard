import {
	defineMessage as formatjsDefineMessage,
	defineMessages as formatjsDefineMessages,
	type TypedMessageDescriptor,
} from '@formatjs/intl'

// A unit outside `primitives/intl` defines its messages with these, because
// only the primitive imports FormatJS (see the `no-formatjs-import-outside-intl`
// Biome plugin). The module has no `'use client'`, so a server module and a
// pure engine can define messages. `pnpm intl` finds a call of
// `defineMessages` by its name, not by the module it comes from.
/**
 * Defines one message: an `id`, an English `defaultMessage` in ICU syntax, and
 * a `description` for the translator. Give the values of the message as the
 * type argument, such as `defineMessage<{ count: number }>({ … })`. The
 * `defaultMessage` must be a string literal, so the extraction can read it.
 */
export const defineMessage = formatjsDefineMessage

/**
 * Defines a set of messages by key. Each message has an `id`, an English
 * `defaultMessage` in ICU syntax, and a `description` for the translator. The
 * `defaultMessage` must be a string literal, so the extraction can read it.
 * Annotate an exported set with {@link MessageSet}.
 */
export const defineMessages = formatjsDefineMessages

/**
 * The messages that many controls of ui share. A message that one unit owns
 * stays in that unit.
 *
 * @internal
 */
export const intlMessages = defineMessages({
	close: {
		id: 'ui.common.close',
		defaultMessage: 'Close',
		description: 'The name of a button that closes a dialog, a sheet, or a panel.',
	},
	clear: {
		id: 'ui.common.clear',
		defaultMessage: 'Clear',
		description: 'The name of a button that empties a field.',
	},
	clearSelection: {
		id: 'ui.common.clearSelection',
		defaultMessage: 'Clear selection',
		description: 'The name of a button that removes the selected value of a picker.',
	},
	cancel: {
		id: 'ui.common.cancel',
		defaultMessage: 'Cancel',
		description: 'The label of a button that stops an action and makes no change.',
	},
	save: {
		id: 'ui.common.save',
		defaultMessage: 'Save',
		description: 'The label of a button that keeps the changes of a form.',
	},
	confirm: {
		id: 'ui.common.confirm',
		defaultMessage: 'Confirm',
		description: 'The label of a button that does the action that a dialog asks about.',
	},
	loading: {
		id: 'ui.common.loading',
		defaultMessage: 'Loading',
		description:
			'The name of a spinner, or the text of a status line, that shows that content or an action is loading.',
	},
	filters: {
		id: 'ui.common.filters',
		defaultMessage: 'Filters',
		description:
			'The name of a group of filter controls, and the label of the button that opens them.',
	},
	noResults: {
		id: 'ui.common.noResults',
		defaultMessage: 'No results',
		description: 'The text of a list when a search finds no item.',
	},
	system: {
		id: 'ui.common.system',
		defaultMessage: 'System',
		description: 'A setting that follows the setting of the operating system or the browser.',
	},
})

/**
 * The summary of a picker that holds more than one selected item, such as
 * "3 selected". It takes the `count` of the items.
 *
 * @internal
 */
export const selectedMessage: TypedMessageDescriptor<{ count: number }> = defineMessage<{
	count: number
}>({
	id: 'ui.common.selected',
	defaultMessage: '{count, plural, other {# selected}}',
	description: 'The summary of a picker that holds more than one selected item.',
})
