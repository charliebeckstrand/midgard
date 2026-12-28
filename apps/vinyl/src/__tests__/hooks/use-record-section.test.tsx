// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { LocaleProvider } from 'ui/providers/locale'
import { expect, it } from 'vitest'
import { useRecordSection } from '../../hooks/use-record-section'
import type { VinylRecord } from '../../types'
import type { SortKey } from '../../utilities/record-sort'
import { makeRecord } from '../fixtures'

/** A reader in Los Angeles. */
function Reader({ children }: { children: ReactNode }) {
	return (
		<LocaleProvider locale="en" timeZone="America/Los_Angeles">
			{children}
		</LocaleProvider>
	)
}

/** The subtitles of a sort, for a reader in Los Angeles. */
const readSection = (by: SortKey) =>
	renderHook(() => useRecordSection(by), { wrapper: Reader }).result.current

it.each<[SortKey, Partial<VinylRecord>, string]>([
	['added', { createdAt: '2026-12-15T12:00:00.000Z' }, 'December 2026'],
	['year', { year: 1959 }, '1950s'],
	['year', { year: undefined, releasedOn: '2012-11-12' }, '2010s'],
	['year', { year: undefined, releasedOn: undefined }, 'No year'],
	['rating', { rating: 4.5 }, '4.5 stars'],
	['rating', { rating: 1 }, '1 star'],
	['rating', { rating: 0 }, 'Not rated'],
	['format', { format: '7-inch' }, '7-inch'],
	['format', { format: 'other' }, 'Other'],
	['format', { format: undefined }, 'Other'],
	['condition', { mediaCondition: 'NM' }, 'Near mint'],
	['condition', { mediaCondition: undefined }, 'Not graded'],
])('puts the sort %s of %o under %s', (by, change, text) => {
	expect(readSection(by)?.(makeRecord(change))).toBe(text)
})

it.each<SortKey>(['title', 'artist', 'label', 'number', 'paid'])(
	'has no subtitles for the sort %s',
	(by) => {
		expect(readSection(by)).toBeUndefined()
	},
)

it('has the month of the reader in the browser, and that of UTC in the markup of the server', () => {
	const record = makeRecord({ createdAt: '2026-12-01T03:00:00.000Z' })

	const Subtitle = () => useRecordSection('added')?.(record)

	expect(readSection('added')?.(record)).toBe('November 2026')

	expect(
		renderToString(
			<Reader>
				<Subtitle />
			</Reader>,
		),
	).toContain('December 2026')
})

it('gives the same function in each render, so the Grid keeps its rows', () => {
	const { result, rerender } = renderHook(() => useRecordSection('added'), { wrapper: Reader })

	const first = result.current

	rerender()

	expect(result.current).toBe(first)
})
