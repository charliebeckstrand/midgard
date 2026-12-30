// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { readCookie, writeCookie } from 'ui/core'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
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

	const props = { records, recordHref: (id: string) => `/?record=${id}`, onOpen: vi.fn() }

	const selection: RecordSelection = {
		records: [],
		picked: [],
		active: true,
		start: vi.fn(),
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

it('keeps the covers in view in a cookie when it opens and when a scroll ends', () => {
	let scroll = 0

	// Each card is 300 px high.
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const index = Number(this.getAttribute('data-row-index'))

		return new DOMRect(0, index * 300 - scroll, 200, 300)
	})

	vi.stubGlobal('innerHeight', 800)

	const records = Array.from({ length: 9 }, (_, index) => makeRecord({ id: `r${index}` }))

	render(<RecordWall records={records} recordHref={(id) => id} onOpen={vi.fn()} />, {
		wrapper: UIProvider,
	})

	expect(readCookie(COVERS_COOKIE)).toBe('0-2')

	scroll = 700

	fireEvent(document, new Event('scrollend'))

	expect(readCookie(COVERS_COOKIE)).toBe('2-4')

	writeCookie(COVERS_COOKIE, '', 0)
})
