// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { RequestError } from 'shared/auth'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMatches } from '../../api/catalog-api'
import { createFolder, fetchFolders, removeFolder } from '../../api/folders-api'
import { fetchRecords, importRecords, removeRecords } from '../../api/records-api'
import { restoreSnapshot, takeSnapshot } from '../../api/snapshots-api'
import { useMatches } from '../../queries/catalog-queries'
import { useImportRecords, useUndoImport } from '../../queries/import-queries'
import { useRestoreSnapshot } from '../../queries/snapshots-queries'
import type { VinylRecord } from '../../types'
import { MATCH_LIMIT } from '../../utilities/catalog-query'
import type { ImportEntry } from '../../utilities/import-records'
import { FOLDERS, makeRecord, makeSnapshot } from '../fixtures'

vi.mock('../../api/catalog-api', () => ({ fetchMatches: vi.fn() }))

vi.mock('../../api/records-api', () => ({
	fetchRecords: vi.fn(),
	importRecords: vi.fn(),
	removeRecords: vi.fn(),
}))

vi.mock('../../api/folders-api', () => ({
	createFolder: vi.fn(),
	fetchFolders: vi.fn(),
	removeFolder: vi.fn(),
}))

vi.mock('../../api/snapshots-api', () => ({ restoreSnapshot: vi.fn(), takeSnapshot: vi.fn() }))

beforeEach(() => {
	for (const call of [createFolder, fetchMatches, importRecords, removeFolder, removeRecords]) {
		vi.mocked(call).mockReset()
	}

	vi.mocked(fetchRecords).mockReset().mockResolvedValue([])

	vi.mocked(fetchFolders).mockReset().mockResolvedValue(FOLDERS)

	vi.mocked(takeSnapshot).mockReset().mockResolvedValue(makeSnapshot())

	vi.mocked(restoreSnapshot).mockReset().mockResolvedValue(makeSnapshot())

	vi.mocked(importRecords).mockImplementation(async (records) => records.map(({ title }) => title))

	vi.mocked(createFolder).mockImplementation(async ({ name }) => ({ id: `new ${name}`, name }))
})

/** A hook in a new client. */
function setup<Result>(useHook: () => Result) {
	const client = new QueryClient()

	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	)

	return renderHook(useHook, { wrapper }).result
}

describe('useMatches', () => {
	const queries = Array.from({ length: MATCH_LIMIT * 2 + 1 }, (_, index) => ({
		title: `Record ${index}`,
		artist: 'Someone',
	}))

	it('reads one part after the other, and keeps the order', async () => {
		vi.mocked(fetchMatches).mockImplementation(async (part) => part.map(({ title }) => ({ title })))

		const hook = setup(() => useMatches(queries))

		expect(hook.current).toMatchObject({ matches: [], isMatching: true })

		await waitFor(() => expect(hook.current.isMatching).toBe(false))

		expect(hook.current.matches).toEqual(queries.map(({ title }) => ({ title })))

		expect(vi.mocked(fetchMatches).mock.calls.map(([part]) => part.length)).toEqual([
			MATCH_LIMIT,
			MATCH_LIMIT,
			1,
		])
	})

	it('keeps the parts that it has when one fails, and goes on from there', async () => {
		vi.mocked(fetchMatches)
			.mockImplementationOnce(async (part) => part.map(() => null))
			.mockRejectedValueOnce(new RequestError('No.', 401))
			.mockImplementation(async (part) => part.map(() => null))

		const hook = setup(() => useMatches(queries))

		await waitFor(() => expect(hook.current.isError).toBe(true))

		expect(hook.current.matches).toHaveLength(MATCH_LIMIT)

		await act(async () => void hook.current.refetch())

		await waitFor(() => expect(hook.current.isMatching).toBe(false))

		expect(hook.current.matches).toHaveLength(queries.length)
	})

	it('asks for nothing with no record', () => {
		expect(setup(() => useMatches([])).current.isMatching).toBe(false)

		expect(fetchMatches).not.toHaveBeenCalled()
	})
})

/** A record of a file, in a folder. */
const makeEntry = (title: string, folder?: string): ImportEntry => ({
	record: { own: {}, catalog: { title, artist: 'Someone' }, folder },
	match: null,
})

describe('useImportRecords', () => {
	/** Gives a function that imports entries. */
	function setupImport() {
		const onAdded = vi.fn()

		const hook = setup(() => useImportRecords(onAdded))

		const startTry = (...entries: ImportEntry[]) =>
			hook.current.mutateAsync({ entries, added: { recordIds: [], folderIds: [] } })

		const send = (...entries: ImportEntry[]) => act(() => startTry(...entries))

		return { onAdded, send, startTry }
	}

	it('puts each record in the folder of its name, and makes a folder that the user does not have once', async () => {
		const { onAdded, send } = setupImport()

		await send(
			makeEntry('Aja', 'office '),
			makeEntry('Blue', 'Attic'),
			makeEntry('Dummy', 'attic'),
			makeEntry('Homework'),
		)

		expect(createFolder).toHaveBeenCalledExactlyOnceWith({ name: 'Attic' })

		expect(
			vi.mocked(importRecords).mock.calls[0]?.[0].map(({ title, folderId }) => [title, folderId]),
		).toEqual([
			['Aja', 'office'],
			['Blue', 'new Attic'],
			['Dummy', 'new Attic'],
			['Homework', undefined],
		])

		expect(onAdded).toHaveBeenCalledExactlyOnceWith({
			recordIds: ['Aja', 'Blue', 'Dummy', 'Homework'],
			folderIds: ['new Attic'],
		})
	})

	it('takes a snapshot of the records before it changes anything', async () => {
		vi.mocked(fetchRecords).mockResolvedValue([makeRecord()])

		const calls: string[] = []

		vi.mocked(takeSnapshot).mockImplementation(async () => {
			calls.push('snapshot')

			return makeSnapshot()
		})

		vi.mocked(createFolder).mockImplementation(async ({ name }) => {
			calls.push('folder')

			return { id: name, name }
		})

		vi.mocked(importRecords).mockImplementation(async () => {
			calls.push('records')

			return ['Aja']
		})

		await setupImport().send(makeEntry('Aja', 'Attic'))

		expect(calls).toEqual(['snapshot', 'folder', 'records'])
	})

	it('takes no snapshot of a collection with no record', async () => {
		await setupImport().send(makeEntry('Aja', 'Attic'))

		expect(importRecords).toHaveBeenCalledOnce()

		expect(takeSnapshot).not.toHaveBeenCalled()
	})

	it('adds nothing when the snapshot fails', async () => {
		vi.mocked(fetchRecords).mockResolvedValue([makeRecord()])

		vi.mocked(takeSnapshot).mockRejectedValue(new RequestError('No.', 500))

		await expect(setupImport().send(makeEntry('Aja', 'Attic'))).rejects.toThrow('No.')

		expect(createFolder).not.toHaveBeenCalled()

		expect(importRecords).not.toHaveBeenCalled()
	})

	it('starts a restore when the import ends', async () => {
		let finish = (_ids: string[]) => {}

		vi.mocked(importRecords).mockImplementation(() => new Promise((resolve) => (finish = resolve)))

		const hook = setup(() => ({
			sent: useImportRecords(() => {}),
			restored: useRestoreSnapshot(),
		}))

		act(() => {
			hook.current.sent.mutate({
				entries: [makeEntry('Aja')],
				added: { recordIds: [], folderIds: [] },
			})

			hook.current.restored.mutate(makeSnapshot())
		})

		await waitFor(() => expect(importRecords).toHaveBeenCalled())

		expect(restoreSnapshot).not.toHaveBeenCalled()

		await act(async () => finish(['Aja']))

		await waitFor(() => expect(restoreSnapshot).toHaveBeenCalledExactlyOnceWith('s1'))
	})

	it('starts an import when the Undo of the last one ends', async () => {
		let finish = () => {}

		vi.mocked(removeRecords).mockImplementation(() => new Promise((resolve) => (finish = resolve)))

		const hook = setup(() => ({ undone: useUndoImport(), sent: useImportRecords(() => {}) }))

		act(() => {
			hook.current.undone.mutate({ recordIds: ['Aja'], folderIds: [] })

			hook.current.sent.mutate({
				entries: [makeEntry('Aja')],
				added: { recordIds: [], folderIds: [] },
			})
		})

		await waitFor(() => expect(removeRecords).toHaveBeenCalled())

		expect(fetchRecords).not.toHaveBeenCalled()

		await act(async () => finish())

		await waitFor(() => expect(importRecords).toHaveBeenCalledOnce())
	})

	it('tells what an import added before it failed, and the next one adds the others', async () => {
		// Two of these do not fit in one request.
		const entries = ['Aja', 'Blue'].map((title) => {
			const entry = makeEntry(title, 'Attic')

			entry.record.own.notes = 'a'.repeat(150_000)

			return entry
		})

		vi.mocked(importRecords)
			.mockResolvedValueOnce(['Aja'])
			.mockRejectedValueOnce(new RequestError('No.', 500))

		const { onAdded, send } = setupImport()

		await expect(send(...entries)).rejects.toThrow('No.')

		expect(onAdded).toHaveBeenCalledExactlyOnceWith({
			recordIds: ['Aja'],
			folderIds: ['new Attic'],
		})

		vi.mocked(fetchFolders).mockResolvedValue([{ id: 'new Attic', name: 'Attic' }])

		vi.mocked(fetchRecords).mockResolvedValue([
			makeRecord({ title: 'Aja', artist: 'Someone', releaseId: undefined }),
		])

		await send(...entries)

		expect(vi.mocked(importRecords).mock.lastCall?.[0].map(({ title }) => title)).toEqual(['Blue'])

		expect(onAdded).toHaveBeenLastCalledWith({
			recordIds: ['Blue'],
			folderIds: [],
			hasSnapshot: true,
		})
	})

	it('tells nothing for an import that added nothing before it failed', async () => {
		vi.mocked(importRecords).mockRejectedValue(new RequestError('No.', 500))

		const { onAdded, send } = setupImport()

		await expect(send(makeEntry('Aja'))).rejects.toThrow('No.')

		expect(onAdded).not.toHaveBeenCalled()
	})

	it('starts an import when the last one ends, so that a file sent twice adds each record once', async () => {
		const stored: VinylRecord[] = [makeRecord()]

		vi.mocked(fetchRecords).mockImplementation(async () => [...stored])

		vi.mocked(importRecords).mockImplementation(async (records) =>
			records.map(({ title, artist }) => {
				stored.push(makeRecord({ id: title, title, artist, releaseId: undefined }))

				return title
			}),
		)

		const { onAdded, startTry } = setupImport()

		await act(() => Promise.all([startTry(makeEntry('Aja')), startTry(makeEntry('Aja'))]))

		expect(onAdded).toHaveBeenCalledExactlyOnceWith({
			recordIds: ['Aja'],
			folderIds: [],
			hasSnapshot: true,
		})

		// The second import changes nothing, so it does not take the place of an older snapshot.
		expect(takeSnapshot).toHaveBeenCalledOnce()
	})

	it('adds the second copy of a record when the collection has one', async () => {
		vi.mocked(fetchRecords).mockResolvedValue([
			makeRecord({ title: 'Aja', artist: 'Someone', releaseId: undefined }),
		])

		const { onAdded, send } = setupImport()

		await send(makeEntry('Aja'), makeEntry('Aja'))

		expect(onAdded).toHaveBeenCalledExactlyOnceWith({
			recordIds: ['Aja'],
			folderIds: [],
			hasSnapshot: true,
		})
	})
})

it('takes back the records and the folders of an import, but no folder that is gone', async () => {
	vi.mocked(fetchFolders).mockResolvedValue([...FOLDERS, { id: 'attic', name: 'Attic' }])

	const hook = setup(useUndoImport)

	await act(() =>
		hook.current.mutateAsync({ recordIds: ['r1', 'r2'], folderIds: ['attic', 'gone'] }),
	)

	expect(removeRecords).toHaveBeenCalledExactlyOnceWith(['r1', 'r2'])

	expect(vi.mocked(removeFolder).mock.calls).toEqual([['attic']])
})
