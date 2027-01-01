// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { RecordView } from '../../components/record-view'

/** The viewer of an album with one track at each position, or with tracks that still load. */
const view = (positions?: string[]) => (
	<RecordView
		title="Kid A"
		artist="Radiohead"
		read={{
			tracks: positions?.map((position) => ({ position, title: `Song ${position}` })),
			isError: false,
			failureCount: 0,
			retry: () => {},
		}}
	>
		Facts
	</RecordView>
)

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

/** The titles that show. */
const songs = () => screen.queryAllByText(/^Song/).map(({ textContent }) => textContent)

it('shows no tracks until a press on the record, and puts it back on the next press', () => {
	render(view(['A1', 'B1']))

	const disc = screen.getByRole('button', { name: 'Tracks' })

	expect(disc).toHaveAttribute('aria-expanded', 'false')

	expect(songs()).toEqual([])

	fireEvent.click(disc)

	expect(disc).toHaveAttribute('aria-expanded', 'true')

	expect(songs()).toEqual(['Song A1', 'Song B1'])

	fireEvent.click(disc)

	expect(songs()).toEqual([])
})

it('has a record for each disc, and shows the tracks of the one that is pressed', () => {
	render(view(['A1', 'B1', 'C1', 'D1']))

	press('Tracks of record 2')

	expect(songs()).toEqual(['Song C1', 'Song D1'])

	expect(screen.getByRole('heading', { name: 'Record 2 of 2' })).toBeInTheDocument()

	press('Tracks of record 1')

	expect(songs()).toEqual(['Song A1', 'Song B1'])
})

it('has one record with all the tracks when no track names its side', () => {
	render(view(['1', '2', '3']))

	press('Tracks')

	expect(songs()).toEqual(['Song 1', 'Song 2', 'Song 3'])

	expect(screen.queryByText(/^Side/)).toBeNull()
})

it('has one record while the tracks load, and keeps it open when the others come', () => {
	const { rerender } = render(view())

	press('Tracks')

	expect(screen.getByText('Loading tracks')).toBeInTheDocument()

	rerender(view(['A1', 'C1']))

	expect(screen.getByRole('button', { name: 'Tracks of record 1' })).toHaveAttribute(
		'aria-expanded',
		'true',
	)

	expect(songs()).toEqual(['Song A1'])
})

it('shows the last record when another pressing has fewer', () => {
	const { rerender } = render(view(['A1', 'C1', 'E1']))

	press('Tracks of record 3')

	rerender(view(['A1', 'C1']))

	expect(songs()).toEqual(['Song C1'])
})

it('shows the facts in place of the tracks, and nothing when the facts close', () => {
	render(view(['A1', 'B1']))

	const disc = screen.getByRole('button', { name: 'Tracks' })

	const details = screen.getByRole('button', { name: 'Record details' })

	fireEvent.click(disc)

	fireEvent.click(details)

	expect(screen.getByText('Facts')).toBeInTheDocument()

	expect(songs()).toEqual([])

	expect(disc).toHaveAttribute('aria-expanded', 'false')

	expect(details).toHaveAttribute('aria-expanded', 'true')

	fireEvent.click(details)

	expect(screen.queryByText('Facts')).toBeNull()

	expect(songs()).toEqual([])
})

it('shows the tracks in place of the facts', () => {
	render(view(['A1', 'B1']))

	press('Record details')

	press('Tracks')

	expect(screen.queryByText('Facts')).toBeNull()

	expect(songs()).toEqual(['Song A1', 'Song B1'])
})

it('closes the facts on Escape, and gives the focus back to their button', () => {
	render(view(['A1', 'B1']))

	press('Tracks')

	press('Record details')

	fireEvent.keyDown(document.body, { key: 'Escape' })

	expect(screen.queryByText('Facts')).toBeNull()

	expect(songs()).toEqual([])

	expect(screen.getByRole('button', { name: 'Record details' })).toHaveFocus()
})
