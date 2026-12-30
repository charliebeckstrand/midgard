// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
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

it('hides two facts after the stars on a phone', () => {
	render(<RecordFacts record={{ label: 'XL', catalogNumber: 'XLLP324', format: '12-inch' }} />)

	expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual(['Label'])

	expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument()
})

it('has the color after the format', () => {
	render(
		<RecordFacts record={{ label: 'XL', format: '7-inch', color: 'Red', pressing: 'Reissue' }} />,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual([
		'Label',
		'Format',
		'Color',
		'Note',
	])

	expect(screen.queryByRole('button', { name: 'About this color' })).toBeNull()
})

it.each([
	['Blue Lagoon (Transparent Light Blue)', 'Blue Lagoon', 'Transparent Light Blue'],
	['Turquoise Marble [Tidal Wave]', 'Turquoise Marble', 'Tidal Wave'],
])('shows the detail of %s in a tooltip on press', async (color, name, detail) => {
	render(<RecordFacts record={{ color }} />)

	expect(screen.getByRole('definition').textContent).toBe(name)

	fireEvent.click(screen.getByRole('button', { name: 'About this color' }))

	expect(await screen.findByRole('tooltip')).toHaveTextContent(detail)
})

it('has a rating with no stars as the first fact that a phone hides', () => {
	const facts = () => screen.getAllByRole('term').map(({ textContent }) => textContent)

	render(<RecordFacts record={{ label: 'XL', format: '12-inch' }} rating="No stars" unrated />)

	expect(facts()).toEqual(['Label'])

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	expect(facts()).toEqual(['Label', 'Rating', 'Format'])
})
