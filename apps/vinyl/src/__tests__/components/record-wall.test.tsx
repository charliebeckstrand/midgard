// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import type { CoverArt } from '../../components/cover-art'
import { RecordWall } from '../../components/record-wall'
import type { RecordSelection } from '../../hooks/use-record-selection'
import { makeRecord } from '../fixtures'

/** Counts each render of a cover. */
const drawn = vi.hoisted(() => vi.fn())

vi.mock('../../components/cover-art', () => ({
	CoverArt: ({ picked }: Parameters<typeof CoverArt>[0]) => {
		drawn(picked)

		return null
	},
}))

it('renders only the cover that the user selects', () => {
	const records = ['r1', 'r2', 'r3'].map((id) => makeRecord({ id }))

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

	expect(drawn).toHaveBeenCalledExactlyOnceWith(true)
})
