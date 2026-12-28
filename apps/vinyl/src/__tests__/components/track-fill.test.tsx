// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import { RequestError } from 'shared/auth'
import { AppProviders } from 'shared/providers'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchCatalogTracks } from '../../api/catalog-api'
import { fetchRecord, fetchTracks, saveRecord, saveTracks } from '../../api/records-api'
import { TrackFill } from '../../components/track-fill'
import { recordKeys, useSaveRecord } from '../../queries/records-queries'
import { useRecordTracks, useSavedTracks } from '../../queries/tracks-queries'
import type { SavedTracks, Track, VinylRecord } from '../../types'
import { makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({
	fetchRecord: vi.fn(),
	fetchTracks: vi.fn(),
	saveRecord: vi.fn(),
	saveTracks: vi.fn(),
}))

vi.mock('../../api/catalog-api', () => ({ fetchCatalogTracks: vi.fn() }))

/** A record of an import, whose pressing has the same id. */
const imported = (id: string) => makeRecord({ id, releaseId: id, releaseGroupId: undefined })

const makeTracks = (id: string): Track[] => [{ position: 'A1', title: `Song of ${id}` }]

const refusal = new RequestError('No.', 400)

beforeEach(() => {
	vi.mocked(fetchTracks).mockReset().mockResolvedValue([])

	vi.mocked(fetchCatalogTracks)
		.mockReset()
		.mockImplementation(async ({ releaseId = '' }) => makeTracks(releaseId))

	vi.mocked(saveTracks).mockReset().mockResolvedValue()

	return () => focusManager.setFocused(undefined)
})

/** The page of the user with `records`. `save` gives the save of a record. */
function setup(records: VinylRecord[]) {
	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: 60_000, retry: false } },
	})

	let save: ReturnType<typeof useSaveRecord>['mutate'] = () => {}

	function Page() {
		save = useSaveRecord().mutate

		const { data } = useSavedTracks()

		return (
			<>
				<output>{data?.length}</output>

				<TrackFill records={records} />
			</>
		)
	}

	const page = () => (
		<QueryClientProvider client={client}>
			<Page />
		</QueryClientProvider>
	)

	render(page())

	return {
		client,
		save: (id: string) => act(async () => save({ id, change: { rating: 4 } })),
		/** The tracks that the page has, for the drawer. */
		held: () => client.getQueryData<SavedTracks[]>(recordKeys.tracks),
	}
}

/** The records whose tracks the page asked the catalog for, in order. */
const asked = () => vi.mocked(fetchCatalogTracks).mock.calls.map(([{ releaseId }]) => releaseId)

/** The records whose tracks the page saved, in order. */
const stored = () => vi.mocked(saveTracks).mock.calls.map(([id]) => id)

it('saves the tracks of each record that has none, one after the other, and gives them to the drawer', async () => {
	const kept = { id: 'kept', tracks: makeTracks('kept') }

	vi.mocked(fetchTracks).mockResolvedValue([kept])

	const byHand = makeRecord({ id: 'hand', releaseId: undefined, releaseGroupId: undefined })

	let answer = () => {}

	vi.mocked(fetchCatalogTracks).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				answer = () => resolve(makeTracks('a'))
			}),
	)

	const { held } = setup([imported('a'), makeRecord({ id: 'kept' }), byHand, imported('b')])

	await waitFor(() => expect(asked()).toEqual(['a']))

	expect(vi.mocked(fetchCatalogTracks).mock.calls[0]?.[0]).toMatchObject({ background: true })

	await act(async () => answer())

	await waitFor(() => expect(stored()).toEqual(['a', 'b']))

	expect(saveTracks).toHaveBeenCalledWith('a', makeTracks('a'))

	await waitFor(() =>
		expect(held()).toEqual([
			kept,
			{ id: 'a', tracks: makeTracks('a') },
			{ id: 'b', tracks: makeTracks('b') },
		]),
	)

	expect(asked()).toEqual(['a', 'b'])
})

it('lets the drawer ask for the tracks as a reader while the page asks for them in the background', async () => {
	vi.mocked(fetchCatalogTracks).mockImplementation(({ background }) =>
		background ? new Promise(() => {}) : Promise.resolve(makeTracks('a')),
	)

	const { client } = setup([imported('a')])

	await waitFor(() => expect(asked()).toEqual(['a']))

	const { result } = renderHook(() => useRecordTracks(imported('a')), {
		wrapper: ({ children }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		),
	})

	await waitFor(() => expect(result.current.tracks).toEqual(makeTracks('a')))
})

it('saves nothing for a record that the catalog lists no tracks for, and asks once', async () => {
	vi.mocked(fetchCatalogTracks).mockResolvedValueOnce([])

	const { held } = setup([imported('a'), imported('b')])

	await waitFor(() => expect(held()).toHaveLength(2))

	// The drawer of the record opens with that, and needs no loader.
	expect(held()).toContainEqual({ id: 'a', tracks: [] })

	expect(stored()).toEqual(['b'])

	expect(asked()).toEqual(['a', 'b'])
})

it('goes on after a read or a save that fails, and tries those again when the page shows again', async () => {
	vi.mocked(fetchCatalogTracks).mockRejectedValueOnce(refusal)

	vi.mocked(saveTracks).mockRejectedValueOnce(refusal)

	const { held } = setup([imported('a'), imported('b'), imported('c')])

	await waitFor(() => expect(held()?.map(({ id }) => id)).toEqual(['c']))

	expect(asked()).toEqual(['a', 'b', 'c'])

	act(() => focusManager.setFocused(false))

	act(() => focusManager.setFocused(true))

	await waitFor(() => expect(held()?.map(({ id }) => id)).toEqual(['c', 'a', 'b']))

	expect(asked()).toEqual(['a', 'b', 'c', 'a'])
})

it('stops while the page is hidden', async () => {
	focusManager.setFocused(false)

	setup([imported('a')])

	// The page has the answer, which is that it keeps no tracks.
	await screen.findByText('0')

	expect(fetchCatalogTracks).not.toHaveBeenCalled()

	act(() => focusManager.setFocused(true))

	await waitFor(() => expect(stored()).toEqual(['a']))
})

it('waits for a new read of the tracks, which can have those of the next record', async () => {
	const { client, held } = setup([])

	await waitFor(() => expect(held()).toEqual([]))

	let read = () => {}

	vi.mocked(fetchTracks).mockReturnValue(
		new Promise((resolve) => {
			read = () => resolve([{ id: 'a', tracks: makeTracks('a') }])
		}),
	)

	act(() => void client.invalidateQueries({ queryKey: recordKeys.tracks }))

	render(
		<QueryClientProvider client={client}>
			<TrackFill records={[imported('a')]} />
		</QueryClientProvider>,
	)

	await act(async () => read())

	await waitFor(() => expect(held()).toHaveLength(1))

	expect(fetchCatalogTracks).not.toHaveBeenCalled()
})

it('starts a save of a record after that of the tracks, because the record brings its tracks', async () => {
	let end = () => {}

	vi.mocked(saveTracks).mockReturnValue(
		new Promise((resolve) => {
			end = resolve
		}),
	)

	vi.mocked(fetchRecord).mockResolvedValue(makeRecord({ id: 'a' }))

	vi.mocked(saveRecord).mockResolvedValue(makeRecord({ id: 'a' }))

	const { save } = setup([imported('a')])

	await waitFor(() => expect(stored()).toEqual(['a']))

	await save('a')

	expect(fetchRecord).not.toHaveBeenCalled()

	await act(async () => end())

	await waitFor(() => expect(saveRecord).toHaveBeenCalledOnce())
})

it('shows no toast when a save of the tracks fails, because the user did not start it', async () => {
	vi.mocked(saveTracks).mockRejectedValue(new RequestError('Tracks not saved.', 400))

	vi.mocked(fetchRecord).mockRejectedValue(new RequestError('Rating not saved.', 400))

	let save: ReturnType<typeof useSaveRecord>['mutate'] = () => {}

	function Page() {
		save = useSaveRecord().mutate

		return <TrackFill records={[imported('a')]} />
	}

	render(
		<AppProviders>
			<Page />
		</AppProviders>,
	)

	await waitFor(() => expect(stored()).toEqual(['a']))

	// This save starts after that of the tracks ends, so a toast of the tracks would show first.
	act(() => save({ id: 'a', change: { rating: 4 } }))

	expect(await screen.findByText('Rating not saved.')).toBeInTheDocument()

	expect(screen.queryByText('Tracks not saved.')).toBeNull()
})
