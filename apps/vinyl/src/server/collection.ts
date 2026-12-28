import type { User } from 'auth'
import { GatewayError, getSession, requireGateway } from 'auth'
import { cache } from 'react'
import type { SharedRecord, Sharing, VinylFolder, VinylRecord } from '../types'
import { isId } from '../utilities/is-id'
import { readSharedRecord } from '../utilities/shared-record'
import { mimir } from './mimir'

/** The id of the collection of the signed-in user, and whether its link shows it to others. */
export async function readSharing(): Promise<Sharing> {
	const path = '/api/vinyl/collection'

	const sharing = await requireGateway(path, () => mimir.GET(path))

	// Each user has a collection, so an answer without one is a fault of the gateway.
	if (sharing === undefined) throw new GatewayError(path)

	return sharing
}

/** A collection as its owner sees it. */
export type OwnCollection = {
	user: User
	sharing: Sharing
	records: VinylRecord[]
	folders: VinylFolder[]
}

/**
 * The collection `id` when it is that of the signed-in user, or `undefined` for
 * each other reader. A request reads it once, for the page and for its title.
 *
 * @remarks
 * The reads start together and do not wait for the check of the session, because
 * the gateway checks the session of each read itself. The answer to a guest and
 * to another user does not wait for the lists: a guest has no session, and
 * another user has a collection with another id.
 */
export const readOwnCollection = cache(async (id: string): Promise<OwnCollection | undefined> => {
	const reach = readSharing()

	const lists = Promise.all([
		requireGateway('/api/vinyl', () => mimir.GET('/api/vinyl')),
		requireGateway('/api/vinyl/folders', () => mimir.GET('/api/vinyl/folders')),
	])

	// An answer can come before the reads, and Node reports a refused promise that nothing awaits.
	for (const read of [reach, lists]) read.catch(() => {})

	const session = await getSession()

	if (session === undefined) return undefined

	const sharing = await reach

	if (sharing.id !== id) return undefined

	const [records = [], folders = []] = await lists

	return { user: session.user, sharing, records, folders }
})

/** A collection that its owner shares: its records and its folders. */
export type SharedCollection = { records: VinylRecord[]; folders: VinylFolder[] }

/** The shared collection `id`, or `undefined` when there is none or its owner keeps it private. */
export async function readSharedCollection(id: string): Promise<SharedCollection | undefined> {
	if (!isId(id)) return undefined

	const params = { path: { id } }

	const [records, folders] = await Promise.all([
		requireGateway(
			'/api/vinyl/collections/{id}/records',
			() => mimir.GET('/api/vinyl/collections/{id}/records', { params }),
			{ absent: [404] },
		),
		requireGateway(
			'/api/vinyl/collections/{id}/folders',
			() => mimir.GET('/api/vinyl/collections/{id}/folders', { params }),
			{ absent: [404] },
		),
	])

	return records && folders && { records: records.map(readSharedRecord), folders }
}

/** One record of the shared collection `id`, or `undefined` when a visitor cannot see it. */
export async function readSharedItem(
	id: string,
	recordId: string,
): Promise<SharedRecord | undefined> {
	if (!isId(id) || !isId(recordId)) return undefined

	return requireGateway(
		'/api/vinyl/collections/{id}/records/{recordId}',
		() =>
			mimir.GET('/api/vinyl/collections/{id}/records/{recordId}', {
				params: { path: { id, recordId } },
			}),
		{ absent: [404] },
	)
}
