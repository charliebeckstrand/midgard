// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { RecordFacts } from '../../components/record-view'
import { RecordTracks } from '../../components/record-view/record-tracks'

/** The width of the column, which is the height of the cover. The test changes it as a new size of the window does. */
let width = 0

/** Tells the box that its size changed. */
let resize = () => {}

// jsdom has no layout, so the test gives the heights that a browser has: a line of 20 px in each
// row, and the space that the list sets.
beforeEach(() => {
	width = 340

	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		Object.assign(new EventTarget(), {
			matches: query !== '(min-width: 64rem)' && query.includes('(min-width: 48rem)'),
			media: query,
			onchange: null,
			addListener() {},
			removeListener() {},
		}),
	)

	const readStyle = window.getComputedStyle.bind(window)

	vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
		const isCell = element.matches('dt, dd')

		const pad = Number.parseFloat(
			element.closest('dl')?.style.getPropertyValue('--ui-pair-y') || '6',
		)

		const own: Partial<CSSStyleDeclaration> = {
			fontSize: '16px',
			width: `${width}px`,
			height: isCell ? `${20 + 2 * pad + 1}px` : '',
			borderTopWidth: '1px',
			paddingTop: `${pad}px`,
			paddingBottom: `${pad}px`,
		}

		return new Proxy(readStyle(element), {
			get(style, name) {
				const value = Reflect.get(own, name) ?? Reflect.get(style, name)

				return typeof value === 'function' ? value.bind(style) : value
			},
		})
	})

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

const RECORD = {
	color: 'Red',
	releasedOn: '1977',
	country: 'US',
	label: 'Warner',
	genres: ['Rock'],
	catalogNumber: 'BSK 3010',
	format: '12-inch',
	notes: 'A gift.',
} as const

/** The terms that show, in their order. */
const shown = () =>
	screen
		.getAllByRole('term')
		.filter((term) => !term.closest('.invisible'))
		.map(({ textContent }) => textContent)

/** The space on each side of a divider, in pixels. */
const readPad = () =>
	Number.parseFloat(
		screen.getAllByRole('term')[0]?.closest('dl')?.style.getPropertyValue('--ui-pair-y') ?? '',
	)

it('spreads the facts over the height of the cover on a tablet', () => {
	render(<RecordFacts record={RECORD} />)

	expect(shown()).toHaveLength(8)

	// Eight lines, seven dividers, and the space on the two sides of each divider.
	expect(8 * 20 + 7 + 14 * readPad()).toBeCloseTo(340)

	expect(screen.queryByRole('button')).toBeNull()
})

it('opens the facts that do not fit under the others', () => {
	width = 200

	render(<RecordFacts record={RECORD} />)

	expect(shown()).toEqual(['Released', 'Country', 'Label', 'Genres', 'Number'])

	// The button and the gap over it take 40 px.
	expect(5 * 20 + 4 + 8 * readPad()).toBeCloseTo(160)

	fireEvent.click(screen.getByRole('button', { name: 'Show more' }))

	expect(shown()).toHaveLength(8)

	expect(shown().slice(-3)).toEqual(['Format', 'Color', 'Your notes'])
})

it('fits the facts again when the cover changes its size', () => {
	render(<RecordFacts record={RECORD} />)

	width = 200

	act(() => resize())

	expect(shown()).toHaveLength(5)

	width = 340

	act(() => resize())

	expect(shown()).toHaveLength(8)

	expect(screen.queryByRole('button')).toBeNull()
})

it('keeps the gaps of the list for four facts', () => {
	render(
		<RecordFacts record={{ color: 'Red', country: 'US', label: 'Warner', format: '12-inch' }} />,
	)

	expect(shown()).toHaveLength(4)

	expect(readPad()).toBeNaN()
})

it('has the row of the genres before they load', () => {
	render(<RecordFacts record={{ ...RECORD, genres: undefined }} lateGenres />)

	expect(screen.getByText('Unknown')).toBeInTheDocument()
})

it('puts the facts in their places before the page hydrates', () => {
	const html = renderToString(<RecordFacts record={RECORD} />)

	const box = document.createElement('div')

	box.innerHTML = html

	// The list that a tablet shows is as high as the cover.
	expect(box.querySelector('.max-md\\:hidden dl')).toHaveClass(
		'md:max-lg:min-h-[100cqw]',
		'md:max-lg:content-between',
	)
})

it('has the tracks of a tablet in two columns', () => {
	render(<RecordTracks tracks={[{ position: 'A1', title: 'Dreams', seconds: 254 }]} />)

	expect(screen.getByRole('list').parentElement).toHaveClass('md:columns-2')
})
