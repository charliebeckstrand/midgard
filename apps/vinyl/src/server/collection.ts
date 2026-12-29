import type { User } from 'auth'
import { getSession } from 'auth'
import { connection } from 'next/server'
import { cache } from 'react'
import type { Seed } from 'shared/queries'
import { seed } from 'shared/queries'
import type { Sharing, VinylFolder, VinylRecord } from '../types'
import { showsToStranger } from './discogs-client'
import { collectionPath, readFolders, readRecords, readUsername } from './discogs-collection'
import { inProcess } from './in-process'
import { remember } from './remember'

/** How long a visitor sees one read of the collection, in milliseconds. Many visitors then cost the user few requests. */
const SHARED_SPAN = 5 * 60 * 1000

/** How long the server keeps the collection for its owner, in milliseconds. The page of the browser reads it again when it opens. The terms of Discogs allow six hours. */
const OWN_SPAN = 3 * 60 * 60 * 1000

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
async function askIsPublic(): Promise<boolean> {
	return showsToStranger(await collectionPath('folders/0/releases?per_page=1'))
}

/** What {@link askIsPublic} gives, for the visitors. */
const readIsPublic = inProcess('is-public', () => remember(SHARED_SPAN, askIsPublic))

const rememberRecords = inProcess('own-records', () =>
	remember(OWN_SPAN, async () => seed(await readRecords())),
)

const rememberFolders = inProcess('own-folders', () =>
	remember(OWN_SPAN, async () => seed(await readFolders())),
)

const rememberIsPublic = inProcess('own-is-public', () => remember(OWN_SPAN, askIsPublic))

/**
 * A list for a page that asked for it at `asked`. A list from an earlier read
 * counts as old at any age, so the browser reads it again when the page opens.
 */
function seedPage<T>({ data, readAt }: Seed<T>, asked: number): Seed<T> {
	return { data, readAt: readAt < asked ? 0 : readAt }
}

/** Drops the lists and the privacy setting that the server keeps for the owner. Each write calls it, so the next page reads all of them from Discogs. */
export function forgetOwnCollection(): void {
	rememberRecords.forget()

	rememberFolders.forget()

	rememberIsPublic.forget()
}

/**
 * The records from a new read, which the server then keeps. The browser asks for
 * them when the page opens, so the server also reads again whether the
 * collection is public, for the next page.
 */
export async function refreshRecords(): Promise<VinylRecord[]> {
	rememberIsPublic.forget()

	void rememberIsPublic('')

	rememberRecords.forget()

	return (await rememberRecords('')).data
}

/** The folders from a new read, which the server then keeps. */
export async function refreshFolders(): Promise<VinylFolder[]> {
	rememberFolders.forget()

	return (await rememberFolders('')).data
}

/** A collection as its owner sees it, with the time of the read of each list (see {@link seedPage}). */
export type OwnCollection = {
	records: Seed<VinylRecord[]>
	folders: Seed<VinylFolder[]>
	user: User
	sharing: Sharing
}

/**
 * The collection `id` when the reader is its owner, or `undefined` for each
 * other reader. A request reads it once, for the page and for its title.
 */
export const readOwnCollection = cache(async (id: string): Promise<OwnCollection | undefined> => {
	// Next also renders the page before a request, and that render must not start a read of Discogs.
	await connection()

	const [user, username] = await Promise.all([readOwner(), readUsername()])

	if (user === undefined || username !== id) return undefined

	const asked = Date.now()

	const [records, folders, isPublic] = await Promise.all([
		rememberRecords(''),
		rememberFolders(''),
		// The page needs only "Share" from this, so it shows without it.
		rememberIsPublic('').catch(() => false),
	])

	return {
		records: seedPage(records, asked),
		folders: seedPage(folders, asked),
		user,
		sharing: { id, isPublic },
	}
})

const rememberLists = inProcess('shared-lists', () =>
	remember(SHARED_SPAN, async (): Promise<CollectionLists> => {
		const { records, folders } = await readLists()

		return { records: records.map(hidePrivate), folders }
	}),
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

/** The shared collection `id`, or `undefined` when there is none or its owner keeps it private. */
export async function readSharedCollection(id: string): Promise<CollectionLists | undefined> {
	// The same reason as for the owner.
	await connection()

	if ((await readUsername()) !== id || !(await readIsPublic(''))) return undefined

	return rememberLists('')
}
