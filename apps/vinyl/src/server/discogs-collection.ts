import type { RecordRef, VinylFolder, VinylRecord } from '../types'
import { sortFolders } from '../utilities/folders'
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
	remember(Infinity, async () => {
		const { username } = (await askDiscogs('oauth/identity')) as { username: string }

		return username
	}),
)

/** The name of the account of the token. A token has one account, so the server asks for it once. */
export function readUsername(): Promise<string> {
	return readIdentity('')
}

/** The path of `rest` in the collection of the account. */
export async function collectionPath(rest: string): Promise<string> {
	return `users/${await readUsername()}/collection/${rest}`
}

async function readPage(page: number): Promise<PageJson> {
	const answer = await askDiscogs(await collectionPath('folders/0/releases'), {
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
export async function readRecords(): Promise<VinylRecord[]> {
	const first = await readPage(1)

	const others = await Promise.all(
		Array.from({ length: Math.max(first.pagination.pages - 1, 0) }, (_, index) =>
			readPage(index + 2),
		),
	)

	const copies = [first, ...others].flatMap(({ releases }) => releases)

	// A record that the user adds between two reads moves the last one of a page to the next page.
	return [...new Map(copies.map((copy) => [copy.instance_id, readCopy(copy)])).values()]
}

/** Each folder that the user made, by name. Discogs has two more: one with each record, and one for the records in no other folder. */
export async function readFolders(): Promise<VinylFolder[]> {
	const { folders } = (await askDiscogs(await collectionPath('folders'))) as {
		folders: FolderJson[]
	}

	return sortFolders(
		folders.filter(({ id }) => id > NO_FOLDER_ID).map(({ id, name }) => ({ id: String(id), name })),
	)
}

/** The path of the rating of a release by the account. */
export async function ratingPath(releaseId: string): Promise<string> {
	return `releases/${releaseId}/rating/${await readUsername()}`
}

/** The path of one copy. Discogs finds it by its folder, its release, and its own id. */
export function copyPath({ id, releaseId, folderId }: RecordRef): Promise<string> {
	return collectionPath(`folders/${folderId ?? NO_FOLDER_ID}/releases/${releaseId}/instances/${id}`)
}
