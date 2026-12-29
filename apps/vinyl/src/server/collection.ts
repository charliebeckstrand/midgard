import type { User } from 'auth'
import { getSession } from 'auth'
import { connection } from 'next/server'
import { cache } from 'react'
import type { VinylFolder, VinylRecord } from '../types'
import { readFolders, readRecords, readUsername } from './discogs-collection'
import { remember } from './remember'

/** How long a visitor sees one read of the collection, in milliseconds. Many visitors then cost the user few requests. */
const SHARED_SPAN = 5 * 60 * 1000

/** The records and the folders of a collection. */
export type CollectionLists = { records: VinylRecord[]; folders: VinylFolder[] }

async function readLists(): Promise<CollectionLists> {
	const [records, folders] = await Promise.all([readRecords(), readFolders()])

	return { records, folders }
}

/** The user when they can change the collection, or `undefined`. The app has the token of one account, so only an admin of the site can. */
export const readOwner = cache(async (): Promise<User | undefined> => {
	const session = await getSession()

	return session?.user.roles.includes('admin') ? session.user : undefined
})

/** A collection as its owner sees it. */
export type OwnCollection = CollectionLists & { user: User }

/**
 * The collection `id` when the reader is its owner, or `undefined` for each
 * other reader. A request reads it once, for the page and for its title.
 */
export const readOwnCollection = cache(async (id: string): Promise<OwnCollection | undefined> => {
	// Next also renders the page before a request, and that render must not start a read of Discogs.
	await connection()

	const [user, username] = await Promise.all([readOwner(), readUsername()])

	if (user === undefined || username !== id) return undefined

	return { ...(await readLists()), user }
})

const rememberLists = remember(SHARED_SPAN, async (): Promise<CollectionLists> => {
	const { records, folders } = await readLists()

	return { records: records.map(hidePrivate), folders }
})

/** A record without the fields that Discogs shows only to the owner of a collection. */
function hidePrivate({
	mediaCondition: _media,
	sleeveCondition: _sleeve,
	notes: _notes,
	...shown
}: VinylRecord): VinylRecord {
	return shown
}

/** The collection `id` as each visitor sees it, or `undefined` when it is not that of the account. */
export async function readSharedCollection(id: string): Promise<CollectionLists | undefined> {
	// The same reason as for the owner.
	await connection()

	if ((await readUsername()) !== id) return undefined

	return rememberLists('')
}
