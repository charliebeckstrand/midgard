// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen } from '@testing-library/react'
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
	const tracks = screen.getByRole('heading', { name: /^Record 2 of/ }).parentElement as HTMLElement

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

it('goes to the tracks of a record on a press, and lights it until the reader scrolls', () => {
	render(view(['A1', 'C1']))

	// The list ends before the tracks of record 2 come to the top.
	const scrollTo = layOut(950, 300)

	const list = screen.getByRole('heading', { name: 'Record 1 of 2' }).parentElement?.parentElement

	scrollTo(0)

	press('Tracks of record 2')

	expect(list?.scrollTop).toBe(874)

	expect(getLit()).toEqual([false, true])

	// The frames of the smooth scroll. The line passes record 1 in them.
	for (const top of [100, 500, 700]) {
		scrollTo(top)

		expect(getLit()).toEqual([false, true])
	}

	// A press or a key that does not move the list.
	fireEvent.pointerDown(list as HTMLElement)

	fireEvent.keyDown(list as HTMLElement, { key: 'Tab' })

	expect(getLit()).toEqual([false, true])

	// A slow drag, 1 px in each event.
	scrollTo(699)

	expect(getLit()).toEqual([false, true])

	scrollTo(600)

	expect(getLit()).toEqual([true, false])
})

it('lights the record at the top when the focus scrolls the list', () => {
	render(view(['A1', 'C1']))

	const scrollTo = layOut(950, 300)

	press('Tracks of record 2')

	scrollTo(700)

	fireEvent.focusIn(screen.getByText('Song A1'))

	scrollTo(0)

	expect(getLit()).toEqual([true, false])
})

it('lights the record at the top when the reader stops the scroll to another one', () => {
	render(view(['A1', 'C1']))

	const scrollTo = layOut(950, 300)

	const list = screen.getByRole('heading', { name: 'Record 1 of 2' }).parentElement?.parentElement

	press('Tracks of record 2')

	scrollTo(100)

	fireEvent.wheel(list as HTMLElement)

	scrollTo(101)

	expect(getLit()).toEqual([true, false])

	// The press starts a scroll again, and the last wheel does not count for it.
	press('Tracks of record 2')

	scrollTo(200)

	expect(getLit()).toEqual([false, true])
})

it('keeps the space of the fade above the tracks that it goes to', () => {
	render(view(['A1', 'C1']))

	layOut(500, 300)

	press('Tracks of record 2')

	const list = screen.getByRole('heading', { name: 'Record 1 of 2' }).parentElement?.parentElement

	expect(list?.scrollTop).toBe(424)
})

it('lights a record of a list that does not scroll', () => {
	render(view(['A1', 'C1']))

	layOut(500, 1000)(0)

	press('Tracks of record 2')

	expect(getLit()).toEqual([false, true])

	press('Tracks of record 1')

	expect(getLit()).toEqual([true, false])
})

it('starts again at the first record with the tracks of another pressing', () => {
	const { rerender } = render(view(['A1', 'C1']))

	layOut(500, 1000)(0)

	press('Tracks of record 2')

	rerender(view())

	rerender(view(['A1', 'C1']))

	layOut(500, 1000)(0)

	expect(getLit()).toEqual([true, false])
})

/** Reports a new size of each box that the page observes. */
function stubResize() {
	const resize: (() => void)[] = []

	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(report: () => void) {
				resize.push(report)
			}

			observe() {}

			unobserve() {}

			disconnect() {}
		},
	)

	return () =>
		act(() => {
			for (const report of resize) report()
		})
}

it('reads the record again when the list changes its height', () => {
	const reportResize = stubResize()

	render(view(['A1', 'C1']))

	layOut(700, 800)(200)

	expect(getLit()).toEqual([false, true])

	// The scroll stays where it is, and the end of the list is no longer on the screen.
	layOut(700, 300)

	reportResize()

	expect(getLit()).toEqual([true, false])
})

it('reads the record again when the tracks of the pressed one leave the screen', () => {
	const reportResize = stubResize()

	render(view(['A1', 'C1']))

	const scrollTo = layOut(700, 1000)

	press('Tracks of record 2')

	// The list has nowhere to scroll, so the browser keeps it at the top.
	scrollTo(0)

	expect(getLit()).toEqual([false, true])

	// The tracks of record 2 are no longer on the screen.
	layOut(700, 300)

	reportResize()

	expect(getLit()).toEqual([true, false])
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
