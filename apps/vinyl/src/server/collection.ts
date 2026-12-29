import type { User } from 'auth'
import { getSession } from 'auth'
import { connection } from 'next/server'
import { cache } from 'react'
import type { Sharing, VinylFolder, VinylRecord } from '../types'
import { showsToStranger } from './discogs-client'
import { collectionPath, readFolders, readRecords, readUsername } from './discogs-collection'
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

/** Whether Discogs shows the collection to a person who is not signed in there. The user sets that on Discogs. */
const readIsPublic = remember(SHARED_SPAN, async () =>
	showsToStranger(await collectionPath('folders/0/releases?per_page=1')),
)

/** A collection as its owner sees it. */
export type OwnCollection = CollectionLists & { user: User; sharing: Sharing }

/**
 * The collection `id` when the reader is its owner, or `undefined` for each
 * other reader. A request reads it once, for the page and for its title.
 */
export const readOwnCollection = cache(async (id: string): Promise<OwnCollection | undefined> => {
	// Next also renders the page before a request, and that render must not start a read of Discogs.
	await connection()

	const [user, username] = await Promise.all([readOwner(), readUsername()])

	if (user === undefined || username !== id) return undefined

	const [lists, isPublic] = await Promise.all([
		readLists(),
		// The page needs only "Share" from this, so it shows without it.
		readIsPublic('').catch(() => false),
	])

	return { ...lists, user, sharing: { id, isPublic } }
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

/** The shared collection `id`, or `undefined` when there is none or its owner keeps it private. */
export async function readSharedCollection(id: string): Promise<CollectionLists | undefined> {
	// The same reason as for the owner.
	await connection()

	if ((await readUsername()) !== id || !(await readIsPublic(''))) return undefined

	return rememberLists('')
}
