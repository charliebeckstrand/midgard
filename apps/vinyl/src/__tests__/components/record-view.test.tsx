// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Lightbox } from 'ui/lightbox'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

/** Tells the view which records have tracks past the first 96 px of the list, or below it. */
let scrollTo: (...inView: boolean[]) => void

beforeEach(() => {
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			targets: Element[] = []

			constructor(report: IntersectionObserverCallback) {
				scrollTo = (...inView) =>
					act(() =>
						report(
							inView.map(
								(isIntersecting, index) =>
									({ target: this.targets[index], isIntersecting }) as IntersectionObserverEntry,
							),
							this as unknown as IntersectionObserver,
						),
					)
			}

			observe(target: Element) {
				this.targets.push(target)
			}

			disconnect() {}
		},
	)
})

const getDiscs = () => screen.getAllByRole('button', { name: /^Tracks/ })

describe('on a phone', () => {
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

	it('has the facts in the page or behind the button, and not both', () => {
		render(view(['A1']))

		expect(screen.getByText('Released 2000').closest('.lightbox-beside\\:hidden')).not.toBeNull()

		expect(screen.getByRole('button', { name: 'Record details' })).toHaveClass(
			'not-lightbox-beside:hidden',
		)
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

	it('lights the record whose tracks are in view, and keeps the last one past the tracks', () => {
		render(view(['A1', 'C1']))

		const lit = () =>
			getDiscs().map((disc) => !disc.classList.contains('not-lightbox-beside:brightness-50'))

		expect(lit()).toEqual([true, false])

		scrollTo(true, true)

		expect(lit()).toEqual([true, false])

		scrollTo(false, true)

		expect(lit()).toEqual([false, true])

		// A jump, such as with the End key, goes past all tracks in one step.
		scrollTo(true, true)

		scrollTo(false, false)

		expect(lit()).toEqual([false, true])
	})

	it('goes to the tracks of a record on a press, and tells of no open state', () => {
		render(view(['A1', 'C1']))

		const tracks = screen.getByRole('heading', { name: 'Record 2 of 2' }).parentElement

		vi.spyOn(tracks as HTMLElement, 'offsetTop', 'get').mockReturnValue(500)

		press('Tracks of record 2')

		// The space keeps the heading of the side clear of the fade.
		expect(tracks?.parentElement?.scrollTop).toBe(424)

		for (const disc of getDiscs()) expect(disc).not.toHaveAttribute('aria-expanded')
	})
})

describe('on a wide screen', () => {
	beforeEach(() => {
		const { matchMedia } = window

		vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
			Object.assign(matchMedia(query), { matches: query.includes('(min-width: 56rem)') }),
		)
	})

	/** The titles that show beside the sleeve. */
	const songs = () =>
		[...document.querySelectorAll('[data-slot=lightbox-aside][data-open] [data-disc]')]
			.filter((disc) => !disc.classList.contains('lightbox-beside:hidden'))
			.flatMap((disc) => within(disc as HTMLElement).queryAllByText(/^Song/))
			.map(({ textContent }) => textContent)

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

		const discs = getDiscs()

		for (const disc of discs) expect(disc.className).toMatch(pulled)

		fireEvent.click(discs[0] as HTMLElement)

		for (const disc of discs) expect(disc.className).not.toMatch(pulled)

		fireEvent.click(discs[0] as HTMLElement)

		for (const disc of discs) expect(disc.className).toMatch(pulled)
	})

	it('moves one record to meet the pointer, and keeps several still', () => {
		const { rerender } = render(view(['A1']))

		expect(screen.getByRole('button', { name: 'Tracks' })).toHaveClass(
			'lightbox-beside:hover:[--reach:37.5%]',
		)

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
})
