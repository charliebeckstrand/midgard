// @vitest-environment jsdom
import type { QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { act, render, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchAlbumYears } from '../../api/catalog-api'
import { SharedCollectionProvider } from '../../hooks/use-shared-id'
import { useAlbumYears } from '../../queries/album-years-queries'
import { recordKeys, useRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { makeRecord } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchAlbumYears: vi.fn() }))

vi.mock('../../api/records-api', () => ({ fetchRecords: vi.fn() }))

vi.mock('../../api/shared-api', () => ({ fetchSharedRecords: vi.fn() }))

beforeEach(
	() => void vi.mocked(fetchAlbumYears).mockReset().mockResolvedValue({ 1: 1969, 2: null }),
)

function open(records: VinylRecord[], around = (page: ReactNode) => page) {
	// Some seconds old, so that a new time shows.
	const initial = { ...seed(records), readAt: Date.now() - 10_000 }

	let years: VinylRecord['albumYear'][] = []

	let client: QueryClient | undefined

	function Page() {
		client = useQueryClient()

		const { data } = useRecords(initial)

		useAlbumYears(data)

		years = data.map(({ albumYear }) => albumYear)

		return null
	}

	render(<AppProviders>{around(<Page />)}</AppProviders>)

	return {
		years: () => years,
		readAt: initial.readAt,
		list: () => client?.getQueryState(recordKeys.list),
		makeOld: () =>
			client?.invalidateQueries({ queryKey: recordKeys.list, exact: true, refetchType: 'none' }),
	}
}

it('asks once for each album with no year yet, and puts the years on the records', async () => {
	const { years } = open([
		makeRecord({ id: 'a', albumId: '1' }),
		makeRecord({ id: 'b', albumId: '1' }),
		makeRecord({ id: 'c', albumId: '2' }),
		makeRecord({ id: 'd', albumId: '3', albumYear: 1980 }),
	])

	await waitFor(() => expect(years()).toEqual([1969, 1969, null, 1980]))

	expect(fetchAlbumYears).toHaveBeenCalledExactlyOnceWith(['1', '2'], expect.any(AbortSignal))
})

it('asks for 10 albums at a time, until each one has its year', async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true })

	vi.mocked(fetchAlbumYears).mockImplementation(async (ids) =>
		Object.fromEntries(ids.map((id) => [id, 1969])),
	)

	const { years } = open(
		Array.from({ length: 12 }, (_, at) => makeRecord({ id: `${at}`, albumId: `${at + 100}` })),
	)

	await act(() => vi.advanceTimersByTimeAsync(14_000))

	expect(years().filter(Boolean)).toHaveLength(10)

	await act(() => vi.advanceTimersByTimeAsync(2000))

	expect(years().filter(Boolean)).toHaveLength(12)

	await act(() => vi.advanceTimersByTimeAsync(60_000))

	expect(fetchAlbumYears).toHaveBeenCalledTimes(2)
})

it('asks for nothing for a visitor', async () => {
	open([makeRecord({ albumId: '1' })], (page) => (
		<SharedCollectionProvider id="ann">{page}</SharedCollectionProvider>
	))

	await act(async () => {})

	expect(fetchAlbumYears).not.toHaveBeenCalled()
})

it('keeps the time of the list', async () => {
	const { years, list, readAt } = open([makeRecord({ albumId: '1' })])

	await waitFor(() => expect(years()).toEqual([1969]))

	expect(list()?.dataUpdatedAt).toBe(readAt)
})

it('leaves a list old after a change that failed', async () => {
	let give = (_years: Record<string, number>) => {}

	vi.mocked(fetchAlbumYears).mockReturnValue(
		new Promise((resolve) => {
			give = resolve
		}),
	)

	const { years, list, makeOld } = open([makeRecord({ albumId: '1' })])

	await waitFor(() => expect(fetchAlbumYears).toHaveBeenCalled())

	await act(async () => {
		await makeOld()

		give({ 1: 1969 })
	})

	expect(list()?.isInvalidated).toBe(true)

	expect(years()).toEqual([undefined])
})

it('writes nothing to the list for an answer with no year', async () => {
	vi.mocked(fetchAlbumYears).mockResolvedValue({})

	const { list } = open([makeRecord({ albumId: '1' })])

	await waitFor(() => expect(fetchAlbumYears).toHaveBeenCalled())

	await act(async () => {})

	expect(list()?.dataUpdateCount).toBe(0)
})
