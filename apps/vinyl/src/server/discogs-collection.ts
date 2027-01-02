import { discogsToken } from 'shared/env'
import type { RecordRef, VinylFolder, VinylRecord } from '../types'
import { sortFolders } from '../utilities/folders'
import type { Account, Credential } from './account'
import { askDiscogs } from './discogs-client'
import type { CopyJson } from './discogs-reader'
import { NO_FOLDER_ID, readCopy } from './discogs-reader'
import { inProcess } from './in-process'
import { remember } from './remember'

/** The most records that Discogs gives in one page. */
const PAGE_SIZE = 100

type FolderJson = { id: number; name: string }

type PageJson = { pagination: { pages: number }; releases: CopyJson[] }

const readIdentity = inProcess('identity', () =>
	remember(
		Infinity,
		async (credential: Credential) => {
			const { username } = (await askDiscogs(credential, 'oauth/identity')) as { username: string }

			return username
		},
		({ pool }) => pool,
	),
)

/** The account of the token of the server. A token has one account, so the server asks for its name once. */
export async function readServerAccount(): Promise<Account> {
	const token = discogsToken()

	const credential = { pool: 'server', authorization: token && `Discogs token=${token}` }

	return { ...credential, username: await readIdentity(credential) }
}

/** The path of `rest` in the collection of the account. */
export function collectionPath({ username }: Account, rest: string): string {
	return `users/${username}/collection/${rest}`
}

async function readPage(account: Account, page: number): Promise<PageJson> {
	const answer = await askDiscogs(account, collectionPath(account, 'folders/0/releases'), {
		search: {
			sort: 'added',
			sort_order: 'desc',
			per_page: String(PAGE_SIZE),
			page: String(page),
		},
	})

	return answer as PageJson
}

/** Each record of the collection, the newest first. */
export async function readRecords(account: Account): Promise<VinylRecord[]> {
	const first = await readPage(account, 1)

	const others = await Promise.all(
		Array.from({ length: Math.max(first.pagination.pages - 1, 0) }, (_, index) =>
			readPage(account, index + 2),
		),
	)

	const copies = [first, ...others].flatMap(({ releases }) => releases)

	// A record that the user adds between two reads moves the last one of a page to the next page.
	return [...new Map(copies.map((copy) => [copy.instance_id, readCopy(copy)])).values()]
}

/** Each folder that the user made, by name. Discogs has two more: one with each record, and one for the records in no other folder. */
export async function readFolders(account: Account): Promise<VinylFolder[]> {
	const { folders } = (await askDiscogs(account, collectionPath(account, 'folders'))) as {
		folders: FolderJson[]
	}

	return sortFolders(
		folders.filter(({ id }) => id > NO_FOLDER_ID).map(({ id, name }) => ({ id: String(id), name })),
	)
}

/** The path of the rating of a release by the account. */
export function ratingPath({ username }: Account, releaseId: string): string {
	return `releases/${releaseId}/rating/${username}`
}

/** The path of one copy. Discogs finds it by its folder, its release, and its own id. */
export function copyPath(account: Account, { id, releaseId, folderId }: RecordRef): string {
	return collectionPath(
		account,
		`folders/${folderId ?? NO_FOLDER_ID}/releases/${releaseId}/instances/${id}`,
	)
}
