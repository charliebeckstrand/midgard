// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ReadTracks } from '../../components/record-view'
import type { Track } from '../../types'

/** The height of a row with one line, of the heading, and of the button with the gap over it. */
const LINE = 32

/** The height of the cover under the heading. The test changes it as a new size of the window does. */
let room = 0

/** Tells the list that its size changed. */
let resize = () => {}

// jsdom has no layout, so the test gives the heights that the classes set in a browser.
beforeEach(() => {
	room = 10 * LINE

	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		Object.assign(new EventTarget(), {
			matches: ['(min-width: 48rem)', '(min-width: 64rem)'].includes(query),
			media: query,
			onchange: null,
			addListener() {},
			removeListener() {},
		}),
	)

	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(LINE)

	// The list is as wide as the cover, and the cover is a square.
	vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => room + LINE)

	document.documentElement.style.fontSize = '16px'

	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(callback: () => void) {
				resize = callback
			}
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	)
})

afterEach(() => document.documentElement.style.removeProperty('font-size'))

const makeTracks = (count: number): Track[] =>
	Array.from({ length: count }, (_, index) => ({
		position: `A${index + 1}`,
		title: `Song ${index + 1}`,
	}))

const setup = (count: number) =>
	render(
		<ReadTracks tracks={makeTracks(count)} isError={false} failureCount={0} retry={() => {}} />,
	)

/** The names of the tracks that show, in their order. */
const shown = () =>
	screen
		.getAllByRole('listitem')
		.filter((row) => !row.classList.contains('invisible'))
		.map((row) => row.textContent?.replace(/^A\d+/, ''))

const names = (count: number) => makeTracks(count).map(({ title }) => title)

it('shows each track that fits beside the cover, with no button', () => {
	setup(10)

	expect(shown()).toEqual(names(10))

	expect(screen.queryByRole('button')).toBeNull()
})

it('shows the tracks that do not fit after a press on "Show more"', async () => {
	setup(12)

	expect(shown()).toEqual(names(9))

	// Out of the flow, a hidden row takes no part of the height from the others.
	for (const row of screen.getAllByRole('listitem').slice(9)) {
		expect(row).toHaveClass('invisible', 'absolute')
	}

	const more = screen.getByRole('button', { name: 'Show more' })

	// The list is positioned, so its padding would take the presses of a button that is not.
	expect(more.closest('.relative')).not.toBeNull()

	fireEvent.click(more)

	expect(shown()).toEqual(names(12))

	fireEvent.click(screen.getByRole('button', { name: 'Show less' }))

	await waitFor(() => expect(shown()).toEqual(names(9)))
})

it('shows each track, with no button, when only the last one does not fit', () => {
	// The last title takes two lines, and the button would take one.
	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
		this: HTMLElement,
	) {
		return this.textContent?.includes('Song 10') ? 2 * LINE : LINE
	})

	setup(10)

	expect(shown()).toEqual(names(10))

	expect(screen.queryByRole('button')).toBeNull()
})

it('numbers the other tracks after the first ones', () => {
	setup(12)

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	const [, others] = screen.getAllByRole('list')

	expect(others).toHaveAttribute('start', '10')
})

it('leaves one full line for the button', () => {
	room = 10.5 * LINE

	setup(12)

	// The ten rows would fit over a button of half a line.
	expect(shown()).toEqual(names(9))
})

it('fits other tracks in a cover of the same size', () => {
	const { rerender } = setup(12)

	rerender(<ReadTracks tracks={makeTracks(10)} isError={false} failureCount={0} retry={() => {}} />)

	expect(shown()).toEqual(names(10))
})

it('settles on one count when each title wraps', () => {
	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(56)

	room = 277

	setup(6)

	expect(shown()).toEqual(names(4))
})

it('fits the tracks again when the cover changes its size', () => {
	setup(12)

	room = 12 * LINE

	act(() => resize())

	expect(shown()).toEqual(names(12))

	expect(screen.queryByRole('button')).toBeNull()

	room = 6 * LINE

	act(() => resize())

	expect(shown()).toEqual(names(5))
})

it.each([
	['spreads five tracks over the height of the cover', 5, 10, true],
	['keeps four tracks together', 4, 10, false],
	['spreads the tracks over the button when four do not fit', 4, 3, true],
])('%s', (_, count, lines, spread) => {
	room = lines * LINE

	setup(count)

	expect(screen.getByRole('list').classList.contains('justify-between')).toBe(spread)
})

it('has the height of the cover, with and without the button', () => {
	const { rerender } = setup(10)

	const readClasses = () => screen.getByRole('list').className.split(' ')

	// The cover is as high as this column is wide. The heading takes 9 units, and the padding of
	// the last row goes 1 unit under the cover.
	const height = 'min-h-[calc(100cqw-(--spacing(8)))]'

	expect(readClasses()).toEqual(expect.arrayContaining([height, '-mb-1']))

	rerender(<ReadTracks tracks={makeTracks(12)} isError={false} failureCount={0} retry={() => {}} />)

	expect(readClasses()).toEqual(expect.arrayContaining([height, 'pb-8', '-mb-8']))
})

it('shows each track on a phone', () => {
	vi.mocked(window.matchMedia).mockRestore()

	setup(12)

	expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(12)

	expect(screen.queryByRole('button')).toBeNull()
})

it.each(['a wide screen', 'a phone'])('gives each length one column on %s', (device) => {
	if (device === 'a phone') vi.mocked(window.matchMedia).mockRestore()

	const lengths = new Map([
		[0, 179],
		[11, 998],
	])

	const tracks = makeTracks(12).map((track, index) => ({ ...track, seconds: lengths.get(index) }))

	render(<ReadTracks tracks={tracks} isError={false} failureCount={0} retry={() => {}} />)

	if (device === 'a wide screen') fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	const rows = screen.getAllByRole('listitem').filter((row) => !row.classList.contains('invisible'))

	const places = rows.map((row) => row.querySelector('[data-longest="16:38"]'))

	expect(places.map((place) => place?.textContent)).toEqual([
		'2:59',
		...Array.from({ length: 10 }, () => ''),
		'16:38',
	])

	for (const place of places) expect(place).toHaveClass('after:content-[attr(data-longest)]')

	// A word that is wider than the title breaks, so it does not go over the length.
	for (const title of screen.getAllByText(/^Song/)) expect(title).toHaveClass('wrap-break-word')
})

it('has no place for the lengths when no track has one', () => {
	setup(3)

	for (const row of screen.getAllByRole('listitem')) {
		expect(row.querySelector('[data-longest]')).toBeNull()
	}
})
