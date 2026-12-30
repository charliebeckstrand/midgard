// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { createFolder, fetchFolders, removeFolder, renameFolder } from '../../api/folders-api'
import { fetchRecords, moveRecords } from '../../api/records-api'
import {
	folderKeys,
	useAddFolder,
	useMoveRecords,
	useRemoveFolder,
	useRenameFolder,
	useRestoreFolder,
} from '../../queries/folders-queries'
import { recordKeys } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { FOLDERS, makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({ fetchRecords: vi.fn(), moveRecords: vi.fn() }))

vi.mock('../../api/folders-api', () => ({
	createFolder: vi.fn(),
	fetchFolders: vi.fn(),
	removeFolder: vi.fn(),
	renameFolder: vi.fn(),
}))

const [living, office] = FOLDERS as [VinylFolder, VinylFolder]

const attic: VinylFolder = { id: 'new', name: 'Attic' }

const loose = makeRecord({ id: 'loose' })

beforeEach(() => {
	vi.mocked(createFolder).mockReset().mockResolvedValue(attic)

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(removeFolder).mockReset().mockResolvedValue()

	vi.mocked(renameFolder).mockReset().mockResolvedValue()

	vi.mocked(fetchRecords).mockReset()

	vi.mocked(moveRecords).mockReset().mockResolvedValue()
})

/** A client with the folders and `records`, and a hook that reads it. */
function setup<Result>(useHook: () => Result, records = [loose]) {
	const client = new QueryClient()

	client.setQueryData(folderKeys.list, FOLDERS)

	client.setQueryData(recordKeys.list, records)

	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	)

	return {
		client,
		hook: renderHook(useHook, { wrapper }).result,
		/** The folder of each cached record. */
		placed: () =>
			client.getQueryData<VinylRecord[]>(recordKeys.list)?.map(({ folderId }) => folderId),
	}
}

it('makes a removed folder again by its name, with the records that are still in no folder', async () => {
	const { client, hook, placed } = setup(useRestoreFolder, [
		loose,
		makeRecord({ id: 'moved', folderId: 'office' }),
		makeRecord({ id: 'other' }),
	])

	await act(() =>
		hook.current.mutateAsync({ name: 'Attic', records: [loose, makeRecord({ id: 'moved' })] }),
	)

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith([loose], 'new')

	expect(client.getQueryData(folderKeys.list)).toEqual([attic, living, office])

	expect(placed()).toEqual(['new', 'office', undefined])
})

it('reads the lists again for a folder that comes back after the user leaves the collection', async () => {
	vi.mocked(fetchRecords).mockResolvedValue([loose])

	const { client, hook, placed } = setup(useRestoreFolder)

	client.clear()

	await act(() => hook.current.mutateAsync({ name: 'Attic', records: [loose] }))

	expect(client.getQueryData(folderKeys.list)).toEqual([attic, living, office])

	expect(placed()).toEqual(['new'])
})

it('makes one folder, and moves only what is left, in a second try after a move that failed', async () => {
	const other = makeRecord({ id: 'other' })

	// One of the two records moved before the failure.
	vi.mocked(moveRecords).mockRejectedValueOnce(new Error('busy'))

	vi.mocked(fetchRecords).mockResolvedValue([loose, { ...other, folderId: 'new' }])

	const { hook, placed } = setup(useRestoreFolder, [loose, other])

	const restore = () => hook.current.mutateAsync({ name: 'Attic', records: [loose, other] })

	await act(async () => {
		await expect(restore()).rejects.toThrow('busy')
	})

	await act(restore)

	expect(createFolder).toHaveBeenCalledOnce()

	expect(moveRecords).toHaveBeenLastCalledWith([loose], 'new')

	expect(placed()).toEqual(['new', 'new'])
})

it('undoes a move from the present folder after the user leaves the collection', async () => {
	const moved = { ...loose, folderId: 'office' }

	vi.mocked(fetchRecords).mockResolvedValue([moved])

	const { client, hook } = setup(useMoveRecords)

	client.clear()

	await act(() => hook.current.mutateAsync({ records: [loose], folderId: null }))

	expect(moveRecords).toHaveBeenCalledExactlyOnceWith([moved], null)
})

it('keeps each folder when two come back at once', async () => {
	vi.mocked(createFolder).mockImplementation(async (name) => ({ id: name, name }))

	const { client, hook } = setup(useRestoreFolder)

	act(() => {
		hook.current.mutate({ name: 'Attic', records: [] })

		hook.current.mutate({ name: 'Cellar', records: [] })
	})

	await waitFor(() =>
		expect(client.getQueryData<VinylFolder[]>(folderKeys.list)?.map(({ name }) => name)).toEqual([
			'Attic',
			'Cellar',
			'Living room',
			'Office',
		]),
	)
})

it('sorts a folder with a new name', async () => {
	const { client, hook } = setup(useRenameFolder)

	await act(() => hook.current.mutateAsync({ ...living, name: 'Shelf' }))

	expect(client.getQueryData(folderKeys.list)).toEqual([office, { ...living, name: 'Shelf' }])
})

it('keeps a new folder, and tells it, when the records do not move into it', async () => {
	vi.mocked(moveRecords).mockRejectedValue(new Error('busy'))

	const { client, hook, placed } = setup(useAddFolder)

	const added = await act(() => hook.current.mutateAsync({ name: 'Attic', records: [loose] }))

	expect(added).toEqual({ folder: attic, moved: false })

	expect(client.getQueryData(folderKeys.list)).toContainEqual(attic)

	expect(placed()).toEqual([undefined])
})

it('moves a long list in parts, and keeps the parts that moved after a failure', async () => {
	const records = Array.from({ length: 25 }, (_, index) => makeRecord({ id: `${index}` }))

	vi.mocked(moveRecords)
		.mockResolvedValueOnce()
		.mockResolvedValueOnce()
		.mockRejectedValueOnce(new Error('busy'))

	const { client, hook, placed } = setup(useMoveRecords, records)

	await act(async () => {
		await expect(hook.current.mutateAsync({ records, folderId: 'office' })).rejects.toThrow('busy')
	})

	expect(vi.mocked(moveRecords).mock.calls.map(([part]) => part.length)).toEqual([10, 10, 5])

	expect(placed()?.filter((folderId) => folderId === 'office')).toHaveLength(20)

	// Some records of the last part can be in the folder, so the list is old.
	expect(client.getQueryState(recordKeys.list)?.isInvalidated).toBe(true)
})

it('deletes a folder after a move and remembers only the records that stayed in it', async () => {
	const leaving = { ...loose, folderId: office.id }
	const staying = makeRecord({ id: 'staying', folderId: office.id })

	const { hook, placed } = setup(
		() => ({ move: useMoveRecords(), remove: useRemoveFolder() }),
		[leaving, staying],
	)

	await act(async () => {
		const moved = hook.current.move.mutateAsync({ records: [leaving], folderId: living.id })
		const removed = hook.current.remove.mutateAsync(office)

		await moved
		expect(await removed).toEqual([staying])
	})

	expect(moveRecords).toHaveBeenNthCalledWith(1, [leaving], living.id)

	expect(moveRecords).toHaveBeenNthCalledWith(2, [staying], null)

	expect(removeFolder).toHaveBeenCalledExactlyOnceWith(office.id)

	expect(placed()).toEqual([living.id, undefined])
})

it.each(['add', 'restore'] as const)(
	'waits for an earlier move before a folder %s',
	async (kind) => {
		let answer: () => void = () => {}

		vi.mocked(moveRecords).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					answer = resolve
				}),
		)

		const { hook, placed } = setup(() => ({
			move: useMoveRecords(),
			add: useAddFolder(),
			restore: useRestoreFolder(),
		}))

		let moved: Promise<unknown> | undefined
		let folder: Promise<unknown> | undefined

		act(() => {
			moved = hook.current.move.mutateAsync({ records: [loose], folderId: office.id })
			folder = hook.current[kind].mutateAsync({ name: attic.name, records: [loose] })
		})

		await waitFor(() => expect(moveRecords).toHaveBeenCalledExactlyOnceWith([loose], office.id))

		expect(createFolder).not.toHaveBeenCalled()

		await act(async () => {
			answer()
			await Promise.all([moved, folder])
		})

		expect(createFolder).toHaveBeenCalledExactlyOnceWith(attic.name)

		if (kind === 'add') {
			expect(moveRecords).toHaveBeenLastCalledWith([{ ...loose, folderId: office.id }], attic.id)

			expect(placed()).toEqual([attic.id])
		} else {
			expect(moveRecords).toHaveBeenCalledOnce()

			expect(placed()).toEqual([office.id])
		}
	},
)
