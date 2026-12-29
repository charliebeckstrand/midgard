// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import type { CoverArt } from '../../components/cover-art'
import { RecordWall } from '../../components/record-wall'
import type { RecordSelection } from '../../hooks/use-record-selection'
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
