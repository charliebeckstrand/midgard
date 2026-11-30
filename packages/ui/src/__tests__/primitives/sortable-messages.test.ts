// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { localeIntl } from '../../primitives/intl/intl-catalog'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'

describe('sortableMessages', () => {
	it('formats the position and the total in the number format of the locale', () => {
		const values = { item: 'A', position: 1200, total: 12000 }

		expect(localeIntl('en-US').formatMessage(sortableMessages.subject, values)).toBe(
			'A, position 1,200 of 12,000',
		)
	})
})
