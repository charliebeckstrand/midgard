// @vitest-environment jsdom

import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { expect, it } from 'vitest'
import { RecordFacts } from '../../components/record-view'

it.each<[string, ComponentProps<typeof RecordFacts>['record'], string[]]>([
	['only facts before the stars', { color: 'Red', label: 'XL' }, ['Color', 'Label']],
	[
		'only facts after the stars',
		{ catalogNumber: 'XLLP324', format: '12-inch' },
		['Number', 'Format'],
	],
	['one fact after the stars', { label: 'XL', format: '12-inch' }, ['Label', 'Format']],
])('shows each fact on a phone, with no toggle, for a record that has %s', (_, record, terms) => {
	render(<RecordFacts record={record} />)

	expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual(terms)

	expect(screen.queryByRole('button')).toBeNull()
})

it('hides two facts after the stars on a phone', () => {
	render(<RecordFacts record={{ label: 'XL', catalogNumber: 'XLLP324', format: '12-inch' }} />)

	expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual(['Label'])

	expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument()
})
