/** The format of a date on the account page: `Oct 6, 2026, 12:40 PM`. */
export const dateFormat: Intl.DateTimeFormatOptions = {
	year: 'numeric',
	month: 'short',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
}

/** The format of the dates in a list item. A day is enough, and it fits next to the buttons on a phone. */
export const dayFormat: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
