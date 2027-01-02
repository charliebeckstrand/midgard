// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Lightbox } from 'ui/lightbox'
import { expect, it } from 'vitest'
import { DetailsButton, RecordView } from '../../components/record-view'

/** The viewer of an album with one track at each position, or with tracks that still load. */
const view = (positions?: string[]) => (
	<Lightbox
		photos={[]}
		index={0}
		details={{
			fallback: 'No cover',
			actions: <DetailsButton>Facts</DetailsButton>,
			content: (
				<RecordView
					title="Kid A"
					artist="Radiohead"
					read={{
						tracks: positions?.map((position) => ({ position, title: `Song ${position}` })),
						isError: false,
						failureCount: 0,
						retry: () => {},
					}}
				/>
			),
		}}
	/>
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

it('opens the details over the tracks, which stay as they are', async () => {
	render(view(['A1', 'B1']))

	press('Tracks')

	expect(screen.queryByText('Facts')).toBeNull()

	press('Record details')

	const dialog = within(await screen.findByRole('dialog', { name: 'Record details' }))

	expect(dialog.getByText('Facts')).toBeInTheDocument()

	expect(songs()).toEqual(['Song A1', 'Song B1'])

	fireEvent.click(dialog.getByRole('button', { name: 'Close' }))

	await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Record details' })).toBeNull())

	expect(songs()).toEqual(['Song A1', 'Song B1'])
})

it('closes the tracks on Escape, and gives the focus back to their record', () => {
	render(view(['A1', 'B1', 'C1']))

	press('Tracks of record 2')

	fireEvent.keyDown(document.body, { key: 'Escape' })

	expect(songs()).toEqual([])

	expect(screen.getByRole('button', { name: 'Tracks of record 2' })).toHaveFocus()
})

it.each([
	{ records: 'one record', sides: ['A1'] },
	{ records: 'each of several records', sides: ['A1', 'C1'] },
])('pulls $records out for the keyboard, until the tracks show', ({ sides }) => {
	render(view(sides))

	const pulled = /focus-visible:\[--out:/

	const discs = screen.getAllByRole('button', { name: /^Tracks/ })

	for (const disc of discs) expect(disc.className).toMatch(pulled)

	fireEvent.click(discs[0] as HTMLElement)

	for (const disc of discs) expect(disc.className).not.toMatch(pulled)

	fireEvent.click(discs[0] as HTMLElement)

	for (const disc of discs) expect(disc.className).toMatch(pulled)
})

it('moves one record to meet the pointer, and keeps several still', () => {
	const { rerender } = render(view(['A1']))

	expect(screen.getByRole('button', { name: 'Tracks' })).toHaveClass('hover:[--reach:37.5%]')

	rerender(view(['A1', 'C1']))

	// A record that moves under the pointer takes the next one away from it.
	for (const disc of screen.getAllByRole('button', { name: /^Tracks of record/ })) {
		expect(disc.className).not.toMatch(/hover\S*(reach|translate)/)
	}
})

it('reaches the corner, a record, its tracks, and then the credit with Tab', () => {
	render(view(['A1', 'C1']))

	press('Tracks of record 1')

	const parts = [
		screen.getByRole('button', { name: 'Record details' }),
		screen.getByRole('button', { name: 'Close' }),
		screen.getByRole('button', { name: 'Tracks of record 1' }),
		screen.getByRole('button', { name: 'Tracks of record 2' }),
		screen.getByText('Song A1'),
		screen.getByText('Radiohead'),
	]

	for (const [at, part] of parts.slice(1).entries()) {
		expect(parts[at]?.compareDocumentPosition(part)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
	}
})
