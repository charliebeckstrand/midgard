import { requireGateway } from 'auth'
import type { SharedRecord, VinylFolder, VinylRecord } from '../types'
import { isId } from '../utilities/is-id'
import { readSharedRecord } from '../utilities/shared-record'
import { mimir } from './mimir'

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
