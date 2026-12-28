// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { createFolder, fetchFolders, orderFolders } from '../../api/folders-api'
import { fetchRecords } from '../../api/records-api'
import { folderKeys, useOrderFolders, useRestoreFolder } from '../../queries/folders-queries'
import { recordKeys } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { FOLDERS, makeRecord } from '../fixtures'

vi.mock('../../api/records-api', () => ({ fetchRecords: vi.fn() }))

vi.mock('../../api/folders-api', () => ({
	createFolder: vi.fn(),
	fetchFolders: vi.fn(),
	orderFolders: vi.fn(),
}))

const [living, office] = FOLDERS as [VinylFolder, VinylFolder]

beforeEach(() => {
	for (const call of [createFolder, fetchFolders, orderFolders]) vi.mocked(call).mockReset()
})

/** A client with the folders and `records`, and a hook that reads it. */
function setup<Result>(useHook: () => Result, records = [makeRecord()]) {
	const client = new QueryClient()

	client.setQueryData(folderKeys.list, FOLDERS)

	client.setQueryData(recordKeys.list, records)

	const invalidate = vi.spyOn(client, 'invalidateQueries')

	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	)

	return { client, invalidate, hook: renderHook(useHook, { wrapper }).result }
}

it('shows an order at once, and reads the folders again only after the last move', async () => {
	const answers: (() => void)[] = []

	vi.mocked(orderFolders).mockImplementation(
		() => new Promise((resolve) => answers.push(() => resolve([]))),
	)

	const { client, invalidate, hook } = setup(useOrderFolders)

	act(() => {
		hook.current.mutate([office, living])

		hook.current.mutate([living, office])
	})

	await waitFor(() => expect(orderFolders).toHaveBeenCalledExactlyOnceWith(['office', 'living']))

	await act(async () => answers[0]?.())

	await waitFor(() => expect(orderFolders).toHaveBeenLastCalledWith(['living', 'office']))

	expect(client.getQueryData(folderKeys.list)).toEqual([living, office])

	expect(invalidate).not.toHaveBeenCalled()

	await act(async () => answers[1]?.())

	await waitFor(() =>
		expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: folderKeys.list }),
	)
})

it('makes a removed folder again in its place, with the records that are still in no folder', async () => {
	vi.mocked(createFolder).mockResolvedValue({ id: 'new', name: 'Attic' })

	vi.mocked(orderFolders).mockResolvedValue([])

	const { client, hook } = setup(useRestoreFolder, [
		makeRecord({ id: 'loose' }),
		makeRecord({ id: 'moved', folderId: 'office' }),
		makeRecord({ id: 'other' }),
	])

	await act(() =>
		hook.current.mutateAsync({ name: 'Attic', index: 1, recordIds: ['loose', 'moved'] }),
	)

	expect(createFolder).toHaveBeenCalledExactlyOnceWith({ name: 'Attic', recordIds: ['loose'] })

	await waitFor(() =>
		expect(orderFolders).toHaveBeenCalledExactlyOnceWith(['living', 'new', 'office']),
	)

	expect(client.getQueryData(folderKeys.list)).toEqual([
		living,
		{ id: 'new', name: 'Attic' },
		office,
	])

	expect(
		client.getQueryData<VinylRecord[]>(recordKeys.list)?.map(({ folderId }) => folderId),
	).toEqual(['new', 'office', undefined])
})

it('reads the lists again for a folder that comes back after the user leaves the collection', async () => {
	vi.mocked(createFolder).mockResolvedValue({ id: 'new', name: 'Attic' })

	vi.mocked(orderFolders).mockResolvedValue([])

	vi.mocked(fetchFolders).mockResolvedValue(FOLDERS)

	vi.mocked(fetchRecords).mockResolvedValue([
		makeRecord({ id: 'loose' }),
		makeRecord({ id: 'moved', folderId: 'office' }),
	])

	const { client, hook } = setup(useRestoreFolder)

	client.clear()

	await act(() =>
		hook.current.mutateAsync({ name: 'Attic', index: 1, recordIds: ['loose', 'moved'] }),
	)

	expect(createFolder).toHaveBeenCalledExactlyOnceWith({ name: 'Attic', recordIds: ['loose'] })

	await waitFor(() =>
		expect(orderFolders).toHaveBeenCalledExactlyOnceWith(['living', 'new', 'office']),
	)

	expect(client.getQueryData(folderKeys.list)).toEqual([
		living,
		{ id: 'new', name: 'Attic' },
		office,
	])

	expect(
		client.getQueryData<VinylRecord[]>(recordKeys.list)?.map(({ folderId }) => folderId),
	).toEqual(['new', 'office'])
})

it('keeps each folder when two come back at once', async () => {
	const answers: (() => void)[] = []

	vi.mocked(createFolder).mockImplementation(
		({ name }) => new Promise((resolve) => answers.push(() => resolve({ id: name, name }))),
	)

	vi.mocked(orderFolders).mockResolvedValue([])

	const { hook } = setup(useRestoreFolder)

	act(() => {
		hook.current.mutate({ name: 'Attic', index: 0, recordIds: [] })

		hook.current.mutate({ name: 'Cellar', index: 1, recordIds: [] })
	})

	await waitFor(() => expect(createFolder).toHaveBeenCalledTimes(2))

	await act(async () => {
		for (const answer of answers) answer()
	})

	await waitFor(() =>
		expect(orderFolders).toHaveBeenLastCalledWith(['Attic', 'Cellar', 'living', 'office']),
	)
})
