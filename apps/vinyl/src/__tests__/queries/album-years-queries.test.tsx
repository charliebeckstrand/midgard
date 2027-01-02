// @vitest-environment jsdom
import { act, render, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchAlbumYears } from '../../api/catalog-api'
import { SharedCollectionProvider } from '../../hooks/use-shared-id'
import { useAlbumYears } from '../../queries/album-years-queries'
import { useRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { makeRecord } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchAlbumYears: vi.fn() }))

vi.mock('../../api/records-api', () => ({ fetchRecords: vi.fn() }))

vi.mock('../../api/shared-api', () => ({ fetchSharedRecords: vi.fn() }))

beforeEach(
	() => void vi.mocked(fetchAlbumYears).mockReset().mockResolvedValue({ 1: 1969, 2: null }),
)

function open(records: VinylRecord[], around = (page: ReactNode) => page) {
	const initial = seed(records)

	let years: VinylRecord['albumYear'][] = []

	function Page() {
		const { data } = useRecords(initial)

		useAlbumYears(data)

		years = data.map(({ albumYear }) => albumYear)

		return null
	}

	render(<AppProviders>{around(<Page />)}</AppProviders>)

	return () => years
}

it('asks once for each album with no year yet, and puts the years on the records', async () => {
	const years = open([
		makeRecord({ id: 'a', albumId: '1' }),
		makeRecord({ id: 'b', albumId: '1' }),
		makeRecord({ id: 'c', albumId: '2' }),
		makeRecord({ id: 'd', albumId: '3', albumYear: 1980 }),
	])

	await waitFor(() => expect(years()).toEqual([1969, 1969, null, 1980]))

	expect(fetchAlbumYears).toHaveBeenCalledExactlyOnceWith(['1', '2'], expect.any(AbortSignal))
})

it('asks for 25 albums at most', async () => {
	open(Array.from({ length: 30 }, (_, at) => makeRecord({ id: `${at}`, albumId: `${at + 100}` })))

	await waitFor(() => expect(fetchAlbumYears).toHaveBeenCalled())

	expect(vi.mocked(fetchAlbumYears).mock.calls[0]?.[0]).toHaveLength(25)
})

it('asks for nothing for a visitor', async () => {
	open([makeRecord({ albumId: '1' })], (page) => (
		<SharedCollectionProvider id="ann">{page}</SharedCollectionProvider>
	))

	await act(async () => {})

	expect(fetchAlbumYears).not.toHaveBeenCalled()
})
