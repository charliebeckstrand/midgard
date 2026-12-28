// @vitest-environment jsdom
import { useQueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchRelease } from '../../api/catalog-api'
import {
	createRecord,
	fetchRecord,
	fetchRecords,
	removeRecords,
	saveRecord,
} from '../../api/records-api'
import {
	recordKeys,
	useAddRecord,
	useHeldRecords,
	useRecords,
	useRemoveRecords,
	useSaveRecord,
} from '../../queries/records-queries'
import { recordDraft } from '../../utilities/record-draft'
import { makeRecord, makeRelease } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchRelease: vi.fn() }))

vi.mock('../../api/records-api', () => ({
	createRecord: vi.fn(),
	fetchRecord: vi.fn(),
	fetchRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

const { tracks: _tracks, ...old } = makeRecord({ id: 'old' })

const added = makeRecord({ id: 'new' })

beforeEach(() => {
	vi.mocked(fetchRelease).mockReset().mockResolvedValue(makeRelease())

	vi.mocked(createRecord).mockReset().mockResolvedValue(added)

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(fetchRecords).mockReset()

	vi.mocked(fetchRecord).mockReset()

	vi.mocked(saveRecord).mockReset()
})

afterEach(() => vi.useRealTimers())

/** The search, and the collection beside it, which `visit` opens and `leave` closes. */
function setup() {
	const initial = seed([old])

	let page: ReturnType<typeof read>

	function read() {
		return {
			client: useQueryClient(),
			records: useRecords(initial).data,
			add: useAddRecord().mutateAsync,
			remove: useRemoveRecords().mutateAsync,
			save: useSaveRecord().mutateAsync,
		}
	}

	function Page() {
		page = read()

		return null
	}

	/** A component of its own, so a render of the page does not render it. */
	function Search() {
		const held = useHeldRecords()

		return <output>{held ? held.map(({ id }) => id).join(' ') : 'no list'}</output>
	}

	// One element for each render, so React does not render the search again with the page.
	const search = <Search />

	const { rerender } = render(<AppProviders>{search}</AppProviders>)

	return {
		read: () => page,
		ids: () => page.records.map(({ id }) => id),
		leave: () => rerender(<AppProviders>{search}</AppProviders>),
		visit: () =>
			rerender(
				<AppProviders>
					{search}
					<Page />
				</AppProviders>,
			),
	}
}

it('puts a new record first in the list with no tracks, and its tracks with the others', async () => {
	const { read, visit } = setup()

	visit()

	act(() => read().client.setQueryData(recordKeys.tracks, []))

	await act(() => read().add({ releaseId: 'united' }))

	const { tracks, ...listed } = added

	await waitFor(() => expect(read().records).toEqual([listed, old]))

	expect(read().client.getQueryData(recordKeys.tracks)).toEqual([{ id: 'new', tracks }])

	expect(fetchRecords).not.toHaveBeenCalled()
})

it('keeps a new record that brings no tracks out of the tracks, so the catalog is asked for those of its album', async () => {
	vi.mocked(createRecord).mockResolvedValue({ ...added, tracks: [] })

	const { read, ids, visit } = setup()

	visit()

	act(() => read().client.setQueryData(recordKeys.tracks, []))

	await act(() => read().add({ releaseId: 'united' }))

	await waitFor(() => expect(ids()).toEqual(['new', 'old']))

	expect(read().client.getQueryData(recordKeys.tracks)).toEqual([])
})

it('gives the held records to a component outside the collection', async () => {
	const { read, visit } = setup()

	expect(screen.getByRole('status')).toHaveTextContent('no list')

	visit()

	await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('old'))

	await act(() => read().remove(['old']))

	await waitFor(() => expect(screen.getByRole('status')).toBeEmptyDOMElement())
})

it('keeps an added record for a visit after Back', async () => {
	const { read, ids, leave, visit } = setup()

	visit()

	const { client } = read()

	await act(() => read().add({ releaseId: 'united' }))

	leave()

	await waitFor(() =>
		expect(client.getQueryCache().find({ queryKey: recordKeys.list })).toBeUndefined(),
	)

	visit()

	expect(ids()).toEqual(['new', 'old'])
})

// The address of a photo holds for at least 45 minutes.
it('reads the list again before a photo address expires', async () => {
	vi.useFakeTimers()

	vi.mocked(fetchRecords).mockResolvedValue([old])

	setup().visit()

	await act(() => vi.advanceTimersByTimeAsync(60_000))

	vi.mocked(fetchRecords).mockClear()

	await act(() => vi.advanceTimersByTimeAsync(44 * 60_000))

	expect(fetchRecords).toHaveBeenCalled()
})

it('writes one change at a time on the record that the last one stored', async () => {
	let stored = makeRecord({ id: 'old', notes: 'From a second device' })

	vi.mocked(fetchRecord).mockImplementation(async () => stored)

	vi.mocked(saveRecord).mockImplementation(
		async (_id, { photos: _photos, cover: _cover, ...draft }) => {
			stored = { ...stored, ...draft }

			return stored
		},
	)

	const { read, visit } = setup()

	visit()

	await act(() =>
		Promise.all([
			read().save({ id: 'old', change: { rating: 4 } }),
			read().save({ id: 'old', change: { title: 'Kid A' } }),
		]),
	)

	expect(saveRecord).toHaveBeenLastCalledWith('old', {
		...recordDraft(makeRecord({ notes: 'From a second device' })),
		rating: 4,
		title: 'Kid A',
	})

	const { tracks: _, ...listed } = stored

	await waitFor(() => expect(read().records).toEqual([listed]))
})
