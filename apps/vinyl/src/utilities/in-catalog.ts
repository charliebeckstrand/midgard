import type { VinylRecord } from '../types'

/** Whether the catalog knows the pressing or the album of a record. A record with neither has no tracks. */
export function inCatalog({ releaseId, releaseGroupId }: VinylRecord): boolean {
	return releaseId !== undefined || releaseGroupId !== undefined
}
