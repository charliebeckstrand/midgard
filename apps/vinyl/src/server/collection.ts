import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'
import type { Seed } from 'shared/queries'
import { seed } from 'shared/queries'
import type { VinylFolder, VinylRecord } from '../types'
import type { Account } from './account'
import { withAlbumYears } from './album-years'
import { GUEST } from './credentials'
import { DiscogsError } from './discogs-client'
import { readFolders, readRecords } from './discogs-collection'
import { inProcess } from './in-process'
import { readerNetwork } from './reader-network'
import { remember } from './remember'
import type { RequestWindow } from './request-window'
import { createRequestWindow, findWindow } from './request-window'
import { isUnauthorized, readAccount } from './session'

/** How long a visitor sees one read of the collection, in milliseconds. Many visitors then cost the user few requests. */
const SHARED_SPAN = 5 * 60 * 1000

/** How long the server keeps the collection for its owner, in milliseconds. The page of the browser reads it again when it opens. The terms of Discogs allow six hours. */
const OWN_SPAN = 3 * 60 * 60 * 1000

/** The records and the folders of a collection. */
export type CollectionLists = { records: VinylRecord[]; folders: VinylFolder[] }

async function readLists(account: Account): Promise<CollectionLists> {
	const [records, folders] = await Promise.all([readRecords(account), readFolders(account)])

	return { records, folders }
}

/**
 * The own lists are apart for each token, and not for each name. After the user
 * takes a token back, a session that still holds it thus gets no list that a newer
 * session read.
 */
const tokenName = ({ pool }: Account) => pool

const rememberRecords = inProcess('own-records', () =>
	remember(OWN_SPAN, async (account: Account) => seed(await readRecords(account)), tokenName),
)

const rememberFolders = inProcess('own-folders', () =>
	remember(OWN_SPAN, async (account: Account) => seed(await readFolders(account)), tokenName),
)

/**
 * A list for a page that asked for it at `asked`. A list from an earlier read
 * counts as old at any age, so the browser reads it again when the page opens.
 */
function seedPage<T>({ data, readAt }: Seed<T>, asked: number): Seed<T> {
	return { data, readAt: readAt < asked ? 0 : readAt }
}

/** Drops the lists that the server keeps for the owner `account`. Each write calls it, so the next page reads them from Discogs. */
export function forgetOwnCollection(account: Account): void {
	rememberRecords.forget(account)

	rememberFolders.forget(account)
}

/** The records from the read in progress or a new read. */
export async function refreshRecords(account: Account): Promise<VinylRecord[]> {
	return withAlbumYears((await rememberRecords(account, 'refresh')).data)
}

/** The folders from the read in progress or a new read. */
export async function refreshFolders(account: Account): Promise<VinylFolder[]> {
	return (await rememberFolders(account, 'refresh')).data
}

/** A collection as its owner sees it, with the time of the read of each list (see {@link seedPage}). */
export type OwnCollection = {
	records: Seed<VinylRecord[]>
	folders: Seed<VinylFolder[]>
	/** The name of the owner on Discogs. */
	username: string
}

/**
 * The collection `id` when the reader is its owner, or `undefined` for each
 * other reader. A request reads it once, for the page and for its title.
 */
export const readOwnCollection = cache(async (id: string): Promise<OwnCollection | undefined> => {
	// Next also renders the page before a request, and that render must not start a read of Discogs.
	await connection()

	const account = await readAccount()

	if (account?.username !== id) return undefined

	const asked = Date.now()

	try {
		const [records, folders] = await Promise.all([
			rememberRecords(account),
			rememberFolders(account),
		])

		return {
			records: seedPage({ ...records, data: withAlbumYears(records.data) }, asked),
			folders: seedPage(folders, asked),
			username: account.username,
		}
	} catch (error) {
		// The user took the token back on Discogs.
		if (isUnauthorized(error)) redirect('/login/expired')

		throw error
	}
})

/** The name of an account on Discogs. Other text, such as `..`, would change the path of the request. */
const USERNAME = /^(?=.*\w)[\w.-]+$/

/** Whether Discogs refuses to show a collection: no account has the name, or its collection is private. */
function isHidden(error: unknown): boolean {
	return error instanceof DiscogsError && (error.status === 403 || error.status === 404)
}

/** The collections that one network can make the server read in each {@link SHARED_SPAN}. A kept collection does not count. */
const SHARED_READS = 10

/** The shared collections that the server read for each network in the last {@link SHARED_SPAN}. */
const sharedReads = inProcess('shared-reads', () => new Map<string, RequestWindow>())

/**
 * Counts a read of a shared collection for `network`, or fails as Discogs does
 * over its limit. All visitors share the requests of the app, and a visitor can
 * name any collection, so without this one visitor could use them all.
 */
async function countSharedRead(network: string): Promise<void> {
	const reads = findWindow(sharedReads, network, () =>
		createRequestWindow(SHARED_READS, SHARED_SPAN, 0),
	)

	if (!reads.hasTurns(0)) throw new DiscogsError(429)

	await reads.nextTurn('reader')
}

/** A collection, and the network of the visitor who asks for it. */
type SharedAsk = Account & { network: string }

const rememberLists = inProcess('shared-lists', () =>
	remember(
		SHARED_SPAN,
		async ({ network, ...account }: SharedAsk): Promise<CollectionLists | undefined> => {
			await countSharedRead(network)

			try {
				const { records, folders } = await readLists(account)

				return { records: records.map(hidePrivate), folders }
			} catch (error) {
				if (isHidden(error)) return undefined

				throw error
			}
		},
		({ username }) => username,
	),
)

/** A record without the fields that Discogs shows only to the owner of a collection. */
function hidePrivate({
	mediaCondition: _media,
	sleeveCondition: _sleeve,
	notes: _notes,
	...shown
}: VinylRecord): VinylRecord {
	return shown
}

/**
 * The collection `id` as each visitor sees it, or `undefined` when Discogs shows
 * none. The app reads it with its own credential, also for a signed-in reader, so
 * that the kept lists never have what Discogs shows to one person only.
 */
export async function readSharedCollection(id: string): Promise<CollectionLists | undefined> {
	// The same reason as for the owner.
	await connection()

	if (!USERNAME.test(id)) return undefined

	const lists = await rememberLists({ ...GUEST, username: id, network: await readerNetwork() })

	return lists && { ...lists, records: withAlbumYears(lists.records) }
}
