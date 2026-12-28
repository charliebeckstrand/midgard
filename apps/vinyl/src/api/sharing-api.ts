import { unwrap } from 'shared/auth'
import { createMimirClient } from 'shared/mimir'
import type { Sharing } from '../types'

/** The calls of the browser to how others reach the collection of the user. */
const mimir = createMimirClient()

/** The id of the collection of the user, and whether its link shows it. */
export function fetchSharing(signal?: AbortSignal): Promise<Sharing> {
	return unwrap(mimir.GET('/api/vinyl/collection', { signal }))
}

/** Lets the link show the collection, or not. The link stays the same. */
export function saveSharing(isPublic: boolean): Promise<Sharing> {
	return unwrap(mimir.PUT('/api/vinyl/collection', { body: { isPublic } }))
}
