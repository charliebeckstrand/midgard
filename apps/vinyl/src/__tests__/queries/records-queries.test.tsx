// @vitest-environment jsdom
import { useQueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { AppProviders } from 'shared/providers'
import { seed } from 'shared/queries'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchRelease } from '../../api/catalog-api'
import {
	createRecord,
	fetchRecords,
	moveRecords,
	removeRecords,
	saveRecord,
} from '../../api/records-api'
import { useMoveRecords } from '../../queries/folders-queries'
import {
	recordKeys,
	useAddRecord,
	useHeldRecords,
	useRecords,
	useRemoveRecords,
	useSaveRecord,
} from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { makeRecord, makeRelease } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchRelease: vi.fn() }))

vi.mock('../../api/records-api', () => ({
	createRecord: vi.fn(),
	fetchRecords: vi.fn(),
	moveRecords: vi.fn(),
	removeRecords: vi.fn(),
	saveRecord: vi.fn(),
}))

const old = makeRecord({ id: 'old' })

beforeEach(() => {
	vi.mocked(fetchRelease).mockReset().mockResolvedValue(makeRelease())

	vi.mocked(createRecord).mockReset().mockResolvedValue('new')

	vi.mocked(moveRecords).mockReset().mockResolvedValue()

	vi.mocked(removeRecords).mockReset().mockResolvedValue()

	vi.mocked(fetchRecords).mockReset()

	vi.mocked(saveRecord).mockReset().mockResolvedValue()
})

afterEach(() => vi.useRealTimers())

/** The search, and the collection beside it, which `visit` opens and `leave` closes. */
function setup() {
	const initial = seed([old])

	let page: ReturnType<typeof useVisit>

	function useVisit() {
		return {
			client: useQueryClient(),
			records: useRecords(initial).data,
			add: useAddRecord().mutateAsync,
			move: useMoveRecords().mutateAsync,
			remove: useRemoveRecords().mutateAsync,
			save: useSaveRecord().mutateAsync,
		}
	}

	function Page() {
		page = useVisit()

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

it('puts a new record first in the list, from the pressing in the catalog', async () => {
	vi.mocked(fetchRelease).mockResolvedValue(makeRelease({ note: 'clear red' }))

	const { read, visit } = setup()

	visit()

	await act(() => read().add({ releaseId: 'united', folderId: 'office' }))

	await waitFor(() => expect(read().records).toHaveLength(2))

	expect(read().records[0]).toEqual({
		id: 'new',
		releaseId: 'united',
		albumId: 'in-rainbows',
		folderId: 'office',
		createdAt: expect.stringMatching(/Z$/),
		title: 'In Rainbows',
		artist: 'Radiohead',
		artists: [{ id: 'radiohead', name: 'Radiohead' }],
		releasedOn: '2008',
		label: 'TBD Records',
		catalogNumber: 'TBD0001',
		format: '12-inch',
		discs: 1,
		color: 'Clear red',
		genres: ['Alternative Rock', 'Art Rock'],
		rating: 0,
	})

	// A read a moment after an add can miss the record.
	expect(fetchRecords).not.toHaveBeenCalled()
})

it('gives a second copy the rating of the first, because Discogs rates the release', async () => {
	const { read, visit } = setup()

	visit()

	await act(() => read().save({ record: old, change: { rating: 4 } }))

	await act(() => read().add({ releaseId: 'united' }))

	await waitFor(() => expect(read().records.map(({ rating }) => rating)).toEqual([4, 4]))

	await act(() => read().save({ record: old, change: { rating: 2, notes: 'A gift' } }))

	await waitFor(() =>
		expect(read().records.map(({ rating, notes }) => [rating, notes])).toEqual([
			[2, undefined],
			[2, 'A gift'],
		]),
	)
})

it('gives a new copy the rating saved while the add was in flight', async () => {
	const { read, visit } = setup()

	visit()

	vi.mocked(createRecord).mockImplementationOnce(async () => {
		await read().save({ record: old, change: { rating: 5 } })

		return 'new'
	})

	await act(async () => {
		await expect(read().add({ releaseId: 'united' })).resolves.toMatchObject({ rating: 5 })
	})

	await waitFor(() => expect(read().records.map(({ rating }) => rating)).toEqual([5, 5]))

	expect(fetchRecords).not.toHaveBeenCalled()
})

it('keeps the known rating when the other copy leaves during the add', async () => {
	const { read, visit } = setup()

	visit()

	await act(() => read().save({ record: old, change: { rating: 4 } }))

	vi.mocked(createRecord).mockImplementationOnce(async () => {
		await read().remove([old])

		return 'new'
	})

	await act(() => read().add({ releaseId: 'united' }))

	await waitFor(() => expect(read().records).toMatchObject([{ id: 'new', rating: 4 }]))
})

it('keeps one copy with its fields when a refresh sees it before the add returns', async () => {
	const { read, visit } = setup()

	visit()

	const added = makeRecord({ id: 'new', notes: 'A gift' })

	vi.mocked(fetchRecords).mockResolvedValue([added, old])

	vi.mocked(createRecord).mockImplementationOnce(async () => {
		await read().client.refetchQueries({ queryKey: recordKeys.list, exact: true })

		return added.id
	})

	await act(async () => {
		await expect(read().add({ releaseId: 'united' })).resolves.toEqual(added)
	})

	await waitFor(() => expect(read().records).toEqual([added, old]))
})

it('gives the held records to a component outside the collection', async () => {
	const { read, visit } = setup()

	expect(screen.getByRole('status')).toHaveTextContent('no list')

	visit()

	await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('old'))

	await act(() => read().remove([old]))

	await waitFor(() => expect(screen.getByRole('status')).toBeEmptyDOMElement())
})

it('reads the list again after a removal that fails, because some of it can be done', async () => {
	vi.mocked(removeRecords).mockRejectedValue(new Error('busy'))

	vi.mocked(fetchRecords).mockResolvedValue([])

	const { read, ids, visit } = setup()

	visit()

	await act(async () => {
		await expect(read().remove([old])).rejects.toThrow('busy')
	})

	await waitFor(() => expect(ids()).toEqual([]))
})

it('reads the fields that Discogs saved before a save failed', async () => {
	vi.mocked(saveRecord).mockRejectedValue(new Error('busy'))

	const saved = { ...old, mediaCondition: 'VG+' } as const

	vi.mocked(fetchRecords).mockResolvedValue([saved])

	const { read, visit } = setup()

	visit()

	await act(async () => {
		await expect(
			read().save({ record: old, change: { mediaCondition: 'VG+', notes: 'A gift' } }),
		).rejects.toThrow('busy')
	})

	await waitFor(() => expect(read().records).toEqual([saved]))

	expect(fetchRecords).toHaveBeenCalledTimes(1)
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

it('reads the list again in the time that the terms of Discogs give', async () => {
	vi.useFakeTimers()

	vi.mocked(fetchRecords).mockResolvedValue([old])

	setup().visit()

	await act(() => vi.advanceTimersByTimeAsync(60_000))

	vi.mocked(fetchRecords).mockClear()

	await act(() => vi.advanceTimersByTimeAsync(30 * 60_000))

	expect(fetchRecords).toHaveBeenCalled()
})

it('sends one save at a time, so the last press stays', async () => {
	const answers: (() => void)[] = []

	vi.mocked(saveRecord).mockImplementation(() => new Promise((resolve) => answers.push(resolve)))

	const { read, visit } = setup()

	visit()

	act(() => {
		void read().save({ record: old, change: { rating: 4 } })

		void read().save({ record: old, change: { rating: 2 } })
	})

	await waitFor(() => expect(saveRecord).toHaveBeenCalledExactlyOnceWith(old, { rating: 4 }))

	await act(async () => answers[0]?.())

	await waitFor(() =>
		expect(saveRecord).toHaveBeenLastCalledWith({ ...old, rating: 4 }, { rating: 2 }),
	)

	await act(async () => answers[1]?.())

	await waitFor(() => expect(read().records[0]?.rating).toBe(2))
})

it('saves and removes a copy from its present folder, not the folder of an old drawer', async () => {
	const { read, visit } = setup()

	visit()

	const moved = { ...old, folderId: 'office' }

	await act(async () => {
		read().client.setQueryData(recordKeys.list, [moved])
		await read().save({ record: old, change: { notes: 'A gift' } })
	})

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith(moved, { notes: 'A gift' })

	await act(() => read().remove([old]))

	expect(removeRecords).toHaveBeenCalledExactlyOnceWith([{ ...moved, notes: 'A gift' }])
})

it('waits for a move before a save or a removal of the copy', async () => {
	const answers: (() => void)[] = []

	vi.mocked(moveRecords).mockImplementation(() => new Promise((resolve) => answers.push(resolve)))

	const { read, visit } = setup()

	visit()

	let moved: Promise<unknown> | undefined
	let saved: Promise<unknown> | undefined
	let removed: Promise<unknown> | undefined

	act(() => {
		moved = read().move({ records: [old], folderId: 'office' })
		saved = read().save({ record: old, change: { notes: 'A gift' } })
		removed = read().remove([old])
	})

	await waitFor(() => expect(moveRecords).toHaveBeenCalledExactlyOnceWith([old], 'office'))

	expect(saveRecord).not.toHaveBeenCalled()

	expect(removeRecords).not.toHaveBeenCalled()

	await act(async () => {
		answers[0]?.()
		await Promise.all([moved, saved, removed])
	})

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith(
		{ ...old, folderId: 'office' },
		{ notes: 'A gift' },
	)

	expect(removeRecords).toHaveBeenCalledExactlyOnceWith([
		{ ...old, folderId: 'office', notes: 'A gift' },
	])
})

it('reads the list after a failed move before the next save', async () => {
	const moved = { ...old, folderId: 'office' }

	vi.mocked(moveRecords).mockRejectedValue(new Error('busy'))

	vi.mocked(fetchRecords).mockResolvedValue([moved])

	const { read, visit } = setup()

	visit()

	await act(async () => {
		const move = read().move({ records: [old], folderId: 'office' })
		const save = read().save({ record: old, change: { notes: 'A gift' } })

		await expect(move).rejects.toThrow('busy')
		await save
	})

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith(moved, { notes: 'A gift' })
})

it('reads the list after the first part of a move while an earlier read runs', async () => {
	const records = [
		old,
		...Array.from({ length: 10 }, (_, index) => makeRecord({ id: String(index) })),
	]

	const firstPart = records.map((record, index) =>
		index < 10 ? { ...record, folderId: 'office' } : { ...record, notes: 'From another device' },
	)

	let answerRead: (records: VinylRecord[]) => void = () => {}
	let answerMove: () => void = () => {}

	vi.mocked(fetchRecords)
		.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					answerRead = resolve
				}),
		)
		.mockResolvedValueOnce(firstPart)

	vi.mocked(moveRecords)
		.mockResolvedValueOnce()
		.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					answerMove = resolve
				}),
		)

	const { read, visit } = setup()

	visit()

	const { client } = read()

	act(() => {
		client.setQueryData(recordKeys.list, records)
	})

	let refresh: Promise<unknown> | undefined
	let move: Promise<unknown> | undefined
	let save: Promise<unknown> | undefined

	act(() => {
		refresh = client.refetchQueries({ queryKey: recordKeys.list, exact: true })
	})

	await waitFor(() => expect(fetchRecords).toHaveBeenCalledOnce())

	act(() => {
		move = read().move({ records, folderId: 'office' })
		save = read().save({ record: old, change: { notes: 'A gift' } })
	})

	await waitFor(() => expect(moveRecords).toHaveBeenCalledTimes(2))

	await waitFor(() => expect(fetchRecords).toHaveBeenCalledTimes(2))

	await waitFor(() => expect(client.getQueryData(recordKeys.list)).toEqual(firstPart))

	await act(async () => {
		answerRead(records)
		await refresh
		answerMove()
		await Promise.all([move, save])
	})

	expect(saveRecord).toHaveBeenCalledExactlyOnceWith(
		{ ...old, folderId: 'office' },
		{ notes: 'A gift' },
	)

	expect(client.getQueryData(recordKeys.list)).toEqual(
		firstPart.map((record) =>
			record.id === old.id ? { ...record, notes: 'A gift' } : { ...record, folderId: 'office' },
		),
	)
})

it.each(['save', 'remove'] as const)(
	'reads the list again after a %s while an earlier read runs',
	async (kind) => {
		let answer: (records: VinylRecord[]) => void = () => {}

		const other = makeRecord({ id: 'other' })

		const later = { ...other, notes: 'From another device' }

		const stored = kind === 'save' ? [{ ...old, notes: 'A gift' }, later] : [later]

		vi.mocked(fetchRecords)
			.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						answer = resolve
					}),
			)
			.mockResolvedValueOnce(stored)

		const { read, visit } = setup()

		visit()

		const { client } = read()

		act(() => {
			client.setQueryData(recordKeys.list, [old, other])
		})

		let refresh: Promise<unknown> | undefined

		act(() => {
			refresh = client.refetchQueries({ queryKey: recordKeys.list, exact: true })
		})

		await waitFor(() => expect(fetchRecords).toHaveBeenCalledOnce())

		await act(async () => {
			if (kind === 'save') await read().save({ record: old, change: { notes: 'A gift' } })
			else await read().remove([old])
		})

		await waitFor(() => expect(fetchRecords).toHaveBeenCalledTimes(2))

		await act(async () => {
			answer([old, other])
			await refresh
		})

		await waitFor(() => expect(client.getQueryData(recordKeys.list)).toEqual(stored))
	},
)

it.each(['before', 'after'] as const)(
	'keeps the read after a failed move with a save %s an add ends',
	async (when) => {
		let answerAdd: (id: string) => void = () => {}
		let answerRead: (records: VinylRecord[]) => void = () => {}

		vi.mocked(createRecord).mockImplementation(
			() =>
				new Promise((resolve) => {
					answerAdd = resolve
				}),
		)

		vi.mocked(moveRecords).mockRejectedValue(new Error('busy'))

		vi.mocked(fetchRecords).mockImplementation(
			() =>
				new Promise((resolve) => {
					answerRead = resolve
				}),
		)

		const { read, visit } = setup()

		visit()

		let add: Promise<unknown> | undefined
		let save: Promise<unknown> | undefined

		act(() => {
			add = read().add({ releaseId: 'united' })
		})

		await waitFor(() => expect(createRecord).toHaveBeenCalledOnce())

		await act(async () => {
			await expect(read().move({ records: [old], folderId: 'office' })).rejects.toThrow('busy')
		})

		await waitFor(() => expect(fetchRecords).toHaveBeenCalledOnce())

		const submit = () =>
			act(() => {
				save = read().save({ record: old, change: { notes: 'A gift' } })
			})

		if (when === 'before') {
			submit()

			await waitFor(() => expect(read().client.isMutating()).toBe(2))
		}

		await act(async () => {
			answerAdd('new')
			await add
		})

		expect(read().client.getQueryState(recordKeys.list)?.isInvalidated).toBe(true)

		if (when === 'after') submit()

		expect(saveRecord).not.toHaveBeenCalled()

		const moved = { ...old, folderId: 'office' }

		await act(async () => {
			answerRead([moved])
			await save
		})

		expect(saveRecord).toHaveBeenCalledExactlyOnceWith(moved, { notes: 'A gift' })
	},
)
