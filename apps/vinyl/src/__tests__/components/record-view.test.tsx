// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { fireEvent, render, screen } from '@testing-library/react'
import { Lightbox } from 'ui/lightbox'
import { expect, it, vi } from 'vitest'
import { RecordView } from '../../components/record-view'

/** The viewer of an album with one track at each position, or with tracks that still load. */
const view = (positions?: string[]) => (
	<Lightbox
		photos={[]}
		index={0}
		details={{
			fallback: 'No cover',
			content: (
				<RecordView
					title="Kid A"
					artist="Radiohead"
					facts="Released 2000"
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

const getDiscs = () => screen.getAllByRole('button', { name: /^Tracks/ })

const songs = () => screen.queryAllByText(/^Song/).map(({ textContent }) => textContent)

it('has the tracks of each record from the start, and then the facts', () => {
	render(view(['A1', 'B1', 'C1']))

	expect(songs()).toEqual(['Song A1', 'Song B1', 'Song C1'])

	expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
		'Record 1 of 2',
		'Record 2 of 2',
		'Details',
	])

	expect(
		screen.getByText('Song C1').compareDocumentPosition(screen.getByText('Released 2000')),
	).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
})

it('gives the scroll of the tracks to the labels of the records', () => {
	render(view(['A1', 'C1']))

	const list = screen.getByRole('heading', { name: 'Record 1 of 2' }).parentElement?.parentElement

	expect(list).toHaveClass('[scroll-timeline:--tracklist]')

	expect(readFileSync('app/globals.css', 'utf8')).toContain('timeline-scope: --tracklist')
})

it('has one record with all the tracks when no track names its side', () => {
	render(view(['1', '2', '3']))

	expect(getDiscs()).toHaveLength(1)

	expect(songs()).toEqual(['Song 1', 'Song 2', 'Song 3'])

	expect(screen.queryByText(/^Side/)).toBeNull()
})

it('shows the facts only when the tracks are there, so the tracks do not move them', () => {
	const { rerender } = render(view())

	expect(screen.getByText('Loading tracks')).toBeInTheDocument()

	expect(screen.queryByText('Released 2000')).toBeNull()

	rerender(view(['A1']))

	expect(screen.getByText('Released 2000')).toBeInTheDocument()
})

/** Gives the list of two records the boxes of a screen: 1000 px of tracks and facts, with record 2 at `second`. */
function layOut(second: number, clientHeight: number) {
	const tracks = screen.getByRole('heading', { name: 'Record 2 of 2' }).parentElement as HTMLElement

	const list = tracks.parentElement as HTMLElement

	vi.spyOn(tracks, 'offsetTop', 'get').mockReturnValue(second)

	vi.spyOn(list, 'scrollHeight', 'get').mockReturnValue(1000)

	vi.spyOn(list, 'clientHeight', 'get').mockReturnValue(clientHeight)

	return (top: number) => fireEvent.scroll(list, { target: { scrollTop: top } })
}

/** Which records are bright. */
const getLit = () => getDiscs().map((disc) => !disc.classList.contains('brightness-50'))

it('lights the record whose tracks are at the top of the list', () => {
	render(view(['A1', 'C1']))

	const scrollTo = layOut(400, 300)

	scrollTo(0)

	expect(getLit()).toEqual([true, false])

	scrollTo(303)

	expect(getLit()).toEqual([true, false])

	scrollTo(304)

	expect(getLit()).toEqual([false, true])

	scrollTo(0)

	expect(getLit()).toEqual([true, false])
})

it('lights the last record at the end of a list that cannot bring its tracks to the top', () => {
	render(view(['A1', 'C1']))

	const scrollTo = layOut(600, 800)

	scrollTo(0)

	expect(getLit()).toEqual([true, false])

	scrollTo(200)

	expect(getLit()).toEqual([false, true])
})

it('goes to the tracks of a record on a press, and lights it until the reader moves the list', () => {
	render(view(['A1', 'C1']))

	// The list shows all its tracks, so it does not scroll.
	layOut(500, 1000)

	const list = screen.getByRole('heading', { name: 'Record 1 of 2' }).parentElement?.parentElement

	press('Tracks of record 2')

	// The space keeps the heading of the side clear of the fade.
	expect(list?.scrollTop).toBe(424)

	expect(getLit()).toEqual([false, true])

	press('Tracks of record 1')

	expect(getLit()).toEqual([true, false])

	press('Tracks of record 2')

	fireEvent.wheel(list as HTMLElement)

	fireEvent.scroll(list as HTMLElement, { target: { scrollTop: 0 } })

	expect(getLit()).toEqual([true, false])
})

it('lights the last record when another pressing has fewer', () => {
	const { rerender } = render(view(['A1', 'C1', 'E1']))

	press('Tracks of record 3')

	rerender(view(['A1', 'C1']))

	expect(getLit()).toEqual([false, true])
})

it('has one record while the tracks load, and the others when they come', () => {
	const { rerender } = render(view())

	expect(screen.getAllByRole('button', { name: 'Tracks' })).toHaveLength(1)

	rerender(view(['A1', 'C1']))

	expect(getDiscs().map((disc) => disc.getAttribute('aria-label'))).toEqual([
		'Tracks of record 1',
		'Tracks of record 2',
	])
})

it('reaches the corner, the records, their tracks, and then the credit with Tab', () => {
	render(view(['A1', 'C1']))

	const parts = [
		screen.getByRole('button', { name: 'Close' }),
		screen.getByRole('button', { name: 'Tracks of record 1' }),
		screen.getByRole('button', { name: 'Tracks of record 2' }),
		screen.getByText('Song A1'),
		screen.getByText('Song C1'),
		screen.getByText('Radiohead'),
	]

	for (const [at, part] of parts.slice(1).entries()) {
		expect(parts[at]?.compareDocumentPosition(part)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
	}
})
