// @vitest-environment jsdom

import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { expect, it } from 'vitest'
import { RecordFacts } from '../../components/record-view'

it.each<[string, ComponentProps<typeof RecordFacts>['record'], string[]]>([
	['only facts before the stars', { country: 'US', label: 'XL' }, ['Country', 'Label']],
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

it('shows secondary facts together on a phone', () => {
	render(<RecordFacts record={{ label: 'XL', catalogNumber: 'XLLP324', format: '12-inch' }} />)

	expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual([
		'Label',
		'Number',
		'Format',
	])

	expect(screen.queryByRole('button')).toBeNull()
})

it('has the color after the format', () => {
	render(
		<RecordFacts record={{ label: 'XL', format: '7-inch', color: 'Red', pressing: 'Reissue' }} />,
	)

	expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual([
		'Label',
		'Format',
		'Color',
		'Note',
	])
})

it('shows the color as the catalog gives it', () => {
	const color = 'Blue Lagoon (Transparent Light Blue), Turquoise [Tidal Wave]'

	render(<RecordFacts record={{ color }} />)

	expect(screen.getByRole('definition').textContent).toBe(color)

	expect(screen.queryByRole('button')).toBeNull()
})

it('keeps the rating ahead of the format when there are no stars', () => {
	const facts = () => screen.getAllByRole('term').map(({ textContent }) => textContent)

	render(<RecordFacts record={{ label: 'XL', format: '12-inch' }} rating="No stars" />)

	expect(facts()).toEqual(['Label', 'Rating', 'Format'])
})
