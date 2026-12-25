import { defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageSet } from '../../primitives/intl/types'

// The values of each message, by key.
type Values = {
	actions: Record<never, never>
	today: Record<never, never>
	openCalendar: Record<never, never>
	closeCalendar: Record<never, never>
	selectDate: Record<never, never>
	selectDates: Record<never, never>
	selectRange: Record<never, never>
	customRange: Record<never, never>
	backToPresets: Record<never, never>
	start: Record<never, never>
	clearStart: Record<never, never>
	rangeStartSet: { date: string }
	end: Record<never, never>
	clearEnd: Record<never, never>
}

/**
 * The messages of the date picker: the placeholders of its trigger, the name
 * of its panel, its toolbar, its Today button, the button that opens its
 * calendar, and the custom range of the relative variant.
 *
 * @internal
 */
export const datePickerMessages: MessageSet<Values> = defineMessages<Values>({
	actions: {
		id: 'ui.datePicker.actions',
		defaultMessage: 'Date picker actions',
		description: 'The name of the toolbar with the Clear and Today buttons below the calendar.',
	},
	today: {
		id: 'ui.datePicker.today',
		defaultMessage: 'Today',
		description: 'The label of the button that selects the date of today.',
	},
	openCalendar: {
		id: 'ui.datePicker.openCalendar',
		defaultMessage: 'Open calendar',
		description: 'The name of the button that opens the calendar of a date field.',
	},
	closeCalendar: {
		id: 'ui.datePicker.closeCalendar',
		defaultMessage: 'Close calendar',
		description: 'The name of the button that closes the calendar of a date field.',
	},
	selectDate: {
		id: 'ui.datePicker.selectDate',
		defaultMessage: 'Select a date',
		description:
			'The text of an empty date picker that holds one date, and the name of the panel that holds its calendar.',
	},
	selectDates: {
		id: 'ui.datePicker.selectDates',
		defaultMessage: 'Select dates',
		description: 'The text of an empty date picker that holds a start date and an end date.',
	},
	selectRange: {
		id: 'ui.datePicker.selectRange',
		defaultMessage: 'Select range',
		description:
			'The text of an empty date picker that holds a range, such as Last 7 days, and the name of its list of ranges.',
	},
	customRange: {
		id: 'ui.datePicker.customRange',
		defaultMessage: 'Custom range',
		description:
			'The button that opens a start date field and an end date field in place of the list of ranges, and the name of that panel.',
	},
	backToPresets: {
		id: 'ui.datePicker.backToPresets',
		defaultMessage: 'Back to presets',
		description: 'The button that goes back from the custom range to the list of ranges.',
	},
	start: {
		id: 'ui.datePicker.start',
		defaultMessage: 'Start',
		description: 'The label of the field of the first date of a custom range.',
	},
	clearStart: {
		id: 'ui.datePicker.clearStart',
		defaultMessage: 'Clear start date',
		description: 'The name of the button that clears the field of the first date of a range.',
	},
	rangeStartSet: {
		id: 'ui.datePicker.rangeStartSet',
		defaultMessage: 'Start date {date}. Select the end date.',
		description:
			'Spoken by a screen reader after the first press in a range calendar. {date} is the full name of the start day, such as Tuesday, June 10, 2025.',
	},
	end: {
		id: 'ui.datePicker.end',
		defaultMessage: 'End',
		description: 'The label of the field of the last date of a custom range.',
	},
	clearEnd: {
		id: 'ui.datePicker.clearEnd',
		defaultMessage: 'Clear end date',
		description: 'The name of the button that clears the field of the last date of a range.',
	},
})
