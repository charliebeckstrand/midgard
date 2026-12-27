import type { CatalogCover, Pressing, RecordCover, VinylRecord } from '../../types'
import { countryName, sortPressings } from '../../utilities/pressing-text'

/** A cover of the archive to choose, and the lines under it. */
export type CoverOption = {
	cover: CatalogCover
	lines: string[]
}

/** Whether two covers are the same picture of the archive. */
export function sameCover(cover: RecordCover | CatalogCover | undefined, other: CatalogCover) {
	return cover?.kind === other.kind && cover.id === other.id
}

/** What names a cover: its place in the record, or the country and the year of its pressing, each on a line. */
function coverLines({ kind, id }: CatalogCover, record: VinylRecord, pressing?: Pressing) {
	if (kind === 'release-group') return ['Album']

	if (id === record.releaseId) return ['This pressing']

	// The list does not hold a pressing that is past its limit.
	if (pressing === undefined) return ['Current cover']

	const lines = [countryName(pressing.country), pressing.releasedOn?.slice(0, 4)].filter(
		(line) => line !== undefined,
	)

	return lines.length === 0 ? ['Unknown pressing'] : lines
}

/**
 * The covers to choose from, each one once. The cover on record is first, then
 * that of the pressing on record, then the country of the reader. A cover that
 * loads later goes to the end, so the order does not change under a press.
 *
 * @param pressings - The pressings with a cover of their own. The list has a
 * limit, so it can leave out the pressing on record.
 * @param own - The cover that the catalog gives the pressing on record. It is
 * that of the album for a pressing with none of its own.
 */
export function coverOptions(
	record: VinylRecord,
	pressings: readonly Pressing[],
	own?: CatalogCover,
	region?: string,
): CoverOption[] {
	const byId = new Map(pressings.map((pressing) => [pressing.id, pressing]))

	const onRecord = record.releaseId === undefined ? undefined : byId.get(record.releaseId)

	const current = record.cover?.kind === 'photo' ? undefined : record.cover

	const covers = [
		current,
		...[onRecord, ...sortPressings(pressings, region)].map(
			(pressing): CatalogCover | undefined => pressing && { kind: 'release', id: pressing.id },
		),
		own,
	].filter((cover) => cover !== undefined)

	// A key that comes again keeps its first place.
	return [...new Map(covers.map((cover) => [cover.id, cover])).values()].map((cover) => ({
		cover,
		lines: coverLines(cover, record, byId.get(cover.id)),
	}))
}
