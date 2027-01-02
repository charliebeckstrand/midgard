// @vitest-environment jsdom

import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { expect, it } from 'vitest'
import { RecordFacts } from '../../components/record-view'

it.each<[string, ComponentProps<typeof RecordFacts>['record'], string[]]>([
	['only its first facts', { country: 'US', label: 'XL' }, ['Country', 'Label']],
	['only its last facts', { catalogNumber: 'XLLP324', format: '12-inch' }, ['Number', 'Format']],
	['a fact of each kind', { label: 'XL', format: '12-inch' }, ['Label', 'Format']],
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

it.each<[string, number | null, string[]]>([
	['both years for a later pressing', 1969, ['First released', 'Released']],
	['one year for a pressing of the same year', 2019, ['Released']],
	['one year for an album with none', null, ['Released']],
])('shows %s', (_, albumYear, terms) => {
	render(<RecordFacts record={{ releasedOn: '2019', albumYear }} />)

	expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual(terms)
})
