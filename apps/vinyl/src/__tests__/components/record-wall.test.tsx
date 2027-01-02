// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { readCookie, writeCookie } from 'ui/core'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { CoverArt } from '../../components/cover-art'
import { RecordWall } from '../../components/record-wall'
import type { RecordSelection } from '../../hooks/use-record-selection'
import { COVERS_COOKIE } from '../../utilities/covers-cookie'
import { makeCover, makeRecord } from '../fixtures'

/** Counts each render of a cover. */
const drawn = vi.hoisted(() => vi.fn())

vi.mock('../../components/cover-art', () => ({
	CoverArt: ({ src }: Parameters<typeof CoverArt>[0]) => {
		drawn(src)

		return null
	},
}))

it('renders only the cover that the user selects', () => {
	const records = ['r1', 'r2', 'r3'].map((id) => makeRecord({ id, cover: makeCover(id) }))

	const props = {
		records,
		colors: new Map(),
		recordHref: (id: string) => `/?record=${id}`,
		onOpen: vi.fn(),
	}

	const selection: RecordSelection = {
		records: [],
		picked: [],
		active: true,
		select: vi.fn(),
		toggle: vi.fn(),
		clear: vi.fn(),
	}

	const { rerender } = render(<RecordWall {...props} selection={selection} />, {
		wrapper: UIProvider,
	})

	drawn.mockClear()

	rerender(<RecordWall {...props} selection={{ ...selection, records: records.slice(1, 2) }} />)

	expect(drawn).toHaveBeenCalledExactlyOnceWith(makeCover('r2').url)
})

it('puts one subtitle above the first cover of each section', () => {
	const records = [1959, 1951, 1964].map((year) =>
		makeRecord({ id: `r${year}`, title: `${year}`, releasedOn: `${year}` }),
	)

	render(
		<RecordWall
			records={records}
			colors={new Map()}
			section={({ releasedOn }) => (Number(releasedOn) < 1960 ? 'Fifties' : 'Sixties')}
			recordHref={(id) => `/?record=${id}`}
			onOpen={vi.fn()}
		/>,
		{ wrapper: UIProvider },
	)

	const wall = screen.getByRole('heading', { name: 'Fifties' }).parentElement?.parentElement

	expect([...(wall?.children ?? [])].map((child) => child.textContent)).toEqual([
		'Fifties',
		expect.stringContaining('1959'),
		expect.stringContaining('1951'),
		'Sixties',
		expect.stringContaining('1964'),
	])
})

/** Renders rows 300 px apart in a window of 800 px. Each column has its own card height. */
function setupScroll({
	length = 9,
	heights = [300],
	section,
}: {
	length?: number
	heights?: number[]
	section?: string
} = {}) {
	writeCookie(COVERS_COOKIE, '', 0)

	let scroll = 0

	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const subtitleHeight = section ? 60 : 0

		const card = this.getAttribute('data-row-index')

		if (card === null) return new DOMRect(0, -scroll, 200, subtitleHeight)

		const index = Number(card)

		const row = Math.floor(index / heights.length)

		return new DOMRect(0, subtitleHeight + row * 300 - scroll, 200, heights[index % heights.length])
	})

	vi.stubGlobal('innerHeight', 800)

	const records = Array.from({ length }, (_, index) => makeRecord({ id: `r${index}` }))

	render(
		<RecordWall
			records={records}
			colors={new Map()}
			section={section ? () => section : undefined}
			recordHref={(id) => id}
			onOpen={vi.fn()}
		/>,
		{ wrapper: UIProvider },
	)

	return (to: number) => {
		scroll = to

		fireEvent(document, new Event('scrollend'))
	}
}

describe('the cookie of the covers in view', () => {
	afterEach(() => {
		writeCookie(COVERS_COOKIE, '', 0)
	})

	it('has the covers of the opening, and then those of the last scroll', () => {
		const scrollTo = setupScroll()

		expect(readCookie(COVERS_COOKIE)).toBe('0-2')

		scrollTo(700)

		expect(readCookie(COVERS_COOKIE)).toBe('2-4')
	})

	it.each([0, 30])('skips the subtitle when its top is %i px above the screen', (offset) => {
		const scrollTo = setupScroll({ section: 'Fifties' })

		scrollTo(900)

		expect(readCookie(COVERS_COOKIE)).toBe('2-5')

		scrollTo(offset)

		expect(readCookie(COVERS_COOKIE)).toBe('0-2')
	})

	it('finds the covers after a long scroll without measuring the whole wall', () => {
		const scrollTo = setupScroll({ length: 64 })

		const measure = vi.mocked(Element.prototype.getBoundingClientRect)

		measure.mockClear()

		scrollTo(54 * 300)

		expect(readCookie(COVERS_COOKIE)).toBe('54-56')

		// Six steps to find the lower edge, three visible cards and two above them.
		expect(measure.mock.calls.length).toBeLessThanOrEqual(11)

		scrollTo(64 * 300)

		expect(readCookie(COVERS_COOKIE)).toBe('54-56')
	})

	it('keeps a taller card when its neighbor ends at the top of the screen', () => {
		const scrollTo = setupScroll({ heights: [300, 200] })

		scrollTo(200)

		expect(readCookie(COVERS_COOKIE)).toBe('0-7')
	})

	it('is not there in a browser with no `scrollend`', () => {
		const handler = Object.getOwnPropertyDescriptor(Document.prototype, 'onscrollend')

		Reflect.deleteProperty(Document.prototype, 'onscrollend')

		onTestFinished(() => {
			if (handler) Object.defineProperty(Document.prototype, 'onscrollend', handler)
		})

		const scrollTo = setupScroll()

		scrollTo(700)

		expect(readCookie(COVERS_COOKIE)).toBeUndefined()
	})
})
