// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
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

it('has a rating with no stars as the first fact that a phone hides', () => {
	const facts = () => screen.getAllByRole('term').map(({ textContent }) => textContent)

	render(<RecordFacts record={{ label: 'XL', format: '12-inch' }} rating="No stars" unrated />)

	expect(facts()).toEqual(['Label'])

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	expect(facts()).toEqual(['Label', 'Rating', 'Format'])
})
