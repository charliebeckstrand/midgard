import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { DiscogsError } from '../../server/discogs-client'
import { readFolders, readRecords, readServerAccount } from '../../server/discogs-collection'
import {
	addRecord,
	changeRecord,
	createFolder,
	moveRecords,
	removeFolder,
	removeRecords,
	renameFolder,
} from '../../server/discogs-edits'

const ask = vi.hoisted(() =>
	vi.fn<(account: object, path: string, request?: object) => Promise<unknown>>(),
)

const ACCOUNT = { pool: 'server', username: 'ada' }

vi.mock('../../server/discogs-client', async (load) => ({
	...(await load<object>()),
	askDiscogs: ask,
}))

/** Gives `answer` to each request. */
function answerWith(answer: (path: string, request?: object) => unknown) {
	ask.mockReset().mockImplementation(async (_account, path, request) => answer(path, request))
}

/** The requests, without their account. */
const sent = () => ask.mock.calls.map(([, ...request]) => request)

const REF = { id: '7', releaseId: '100', folderId: '9' }

const COPY = 'users/ada/collection/folders/9/releases/100/instances/7'

beforeEach(() => answerWith(() => null))

it('reads the name of the account of the server token once', async () => {
	vi.stubEnv('DISCOGS_TOKEN', 'secret')

	onTestFinished(() => void vi.unstubAllEnvs())

	answerWith(() => ({ username: 'ada' }))

	const account = { pool: 'server', authorization: 'Discogs token=secret', username: 'ada' }

	expect([await readServerAccount(), await readServerAccount()]).toEqual([account, account])

	expect(sent()).toEqual([['oauth/identity']])
})

it('stops in production without a token', async () => {
	vi.stubEnv('DISCOGS_TOKEN', '')

	vi.stubEnv('NODE_ENV', 'production')

	onTestFinished(() => void vi.unstubAllEnvs())

	await expect(readServerAccount()).rejects.toThrow('DISCOGS_TOKEN is not set')

	expect(ask).not.toHaveBeenCalled()
})

describe('readRecords', () => {
	it('reads each page, and gives a record of two pages once', async () => {
		const copy = (id: number) => ({
			id,
			instance_id: id,
			folder_id: 1,
			date_added: '2026-01-01T00:00:00Z',
			rating: 0,
			basic_information: { title: `${id}`, artists: [], labels: [], formats: [] },
		})

		answerWith((_path, request) => {
			const { page } = (request as { search: { page: string } }).search

			return { pagination: { pages: 2 }, releases: page === '1' ? [copy(1), copy(2)] : [copy(2)] }
		})

		expect((await readRecords(ACCOUNT)).map(({ id }) => id)).toEqual(['1', '2'])
	})
})

describe('readFolders', () => {
	it('leaves out the two folders of Discogs, and sorts the others by name', async () => {
		answerWith(() => ({
			folders: [
				{ id: 0, name: 'All' },
				{ id: 1, name: 'Uncategorized' },
				{ id: 9, name: 'Jazz' },
				{ id: 8, name: 'ambient' },
			],
		}))

		expect(await readFolders(ACCOUNT)).toEqual([
			{ id: '8', name: 'ambient' },
			{ id: '9', name: 'Jazz' },
		])
	})
})

describe('addRecord', () => {
	it('adds to no folder by default, and gives the id', async () => {
		answerWith(() => ({ instance_id: 7 }))

		expect(await addRecord(ACCOUNT, '100')).toBe('7')

		expect(sent()).toEqual([['users/ada/collection/folders/1/releases/100', { method: 'POST' }]])
	})
})

describe('changeRecord', () => {
	it('writes only the fields of the change', async () => {
		await changeRecord(ACCOUNT, REF, { mediaCondition: 'NM' })

		expect(sent()).toEqual([
			[`${COPY}/fields/1`, { method: 'POST', body: { value: 'Near Mint (NM or M-)' } }],
		])
	})

	it('writes a rating to the copy', async () => {
		await changeRecord(ACCOUNT, REF, { rating: 4 })

		expect(sent()).toEqual([[COPY, { method: 'POST', body: { rating: 4 } }]])
	})

	it('clears the rating and the notes', async () => {
		await changeRecord(ACCOUNT, REF, { rating: 0, notes: '' })

		expect(sent()).toEqual([
			['releases/100/rating/ada', { method: 'DELETE' }],
			[`${COPY}/fields/3`, { method: 'POST', body: { value: '' } }],
		])
	})
})

describe('moveRecords and removeRecords', () => {
	it('moves a record out of its folder', async () => {
		await moveRecords(ACCOUNT, [REF])

		expect(sent()).toEqual([[COPY, { method: 'POST', body: { folder_id: 1 }, priority: 'reader' }]])
	})

	it('removes one copy, and not the others of the release', async () => {
		await removeRecords(ACCOUNT, [REF])

		expect(sent()).toEqual([[COPY, { method: 'DELETE', priority: 'reader' }]])
	})

	it('ends each edit before it tells of a failure', async () => {
		const done: string[] = []

		ask.mockImplementation(async (_account, path) => {
			if (path.endsWith('/7')) throw new Error('refused')

			await new Promise((resolve) => setTimeout(resolve))

			done.push(path)

			return null
		})

		await expect(removeRecords(ACCOUNT, [REF, { ...REF, id: '8' }])).rejects.toThrow('refused')

		expect(done).toHaveLength(1)
	})

	it('lets a reader go before the edits of many records', async () => {
		await removeRecords(ACCOUNT, [REF, { ...REF, id: '8' }])

		await moveRecords(ACCOUNT, [REF, { ...REF, id: '8' }], '4')

		expect(sent().map(([, request]) => request)).toEqual([
			{ method: 'DELETE', priority: 'background' },
			{ method: 'DELETE', priority: 'background' },
			{ method: 'POST', body: { folder_id: 4 }, priority: 'background' },
			{ method: 'POST', body: { folder_id: 4 }, priority: 'background' },
		])
	})
})

describe('a removal of what is gone', () => {
	it('is done for a rating and a folder, and fails for a copy', async () => {
		answerWith(() => {
			throw new DiscogsError(404)
		})

		await expect(changeRecord(ACCOUNT, REF, { rating: 0 })).resolves.toBeUndefined()

		await expect(removeFolder(ACCOUNT, '9')).resolves.toBeUndefined()

		await expect(removeRecords(ACCOUNT, [REF])).rejects.toThrow('404')
	})
})

describe('renameFolder and removeFolder', () => {
	it('sends the new name, and removes the folder by its id', async () => {
		await renameFolder(ACCOUNT, { id: '9', name: 'Jazz' })

		await removeFolder(ACCOUNT, '9')

		expect(sent()).toEqual([
			['users/ada/collection/folders/9', { method: 'POST', body: { name: 'Jazz' } }],
			['users/ada/collection/folders/9', { method: 'DELETE' }],
		])
	})
})

describe('createFolder', () => {
	it('gives the stored folder', async () => {
		answerWith(() => ({ id: 9, name: 'Jazz' }))

		expect(await createFolder(ACCOUNT, 'Jazz')).toEqual({ id: '9', name: 'Jazz' })
	})
})
