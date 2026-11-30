import { defineMessages } from '../intl/intl-messages'
import type { MessageSet } from '../intl/types'

// The values of each select message, by key.
type SelectValues = {
	selected: { count: number }
}

/**
 * The messages of a picker that selects items. `selected` is the summary of a
 * picker that holds more than one selected item, such as "3 selected". It
 * takes the `count` of the items. Listbox, Combobox, and the relative mode of
 * DatePicker read it.
 *
 * @internal
 */
export const selectMessages: MessageSet<SelectValues> = defineMessages<SelectValues>({
	selected: {
		id: 'ui.common.selected',
		defaultMessage: '{count, plural, other {# selected}}',
		description: 'The summary of a picker that holds more than one selected item.',
	},
})
