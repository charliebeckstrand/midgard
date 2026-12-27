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

/** What names a cover: the country and the year of its pressing, each on a line. */
function coverLines({ kind }: CatalogCover, pressing?: Pressing) {
	if (kind === 'release-group') return ['Album']

	// The list does not hold a pressing that is past its limit.
	if (pressing === undefined) return ['Current cover']

	const lines = [countryName(pressing.country), pressing.releasedOn?.slice(0, 4)].filter(
		(line) => line !== undefined,
	)

	return lines.length === 0 ? ['Unknown pressing'] : lines
}

/**
 * The covers to choose from, each one once, in the order of their pressings: the
 * country of the reader first, then by date. The cover on record has its place
 * among them. When it has no pressing there, such as the cover of the album, it
 * is first. A cover that loads later goes to the end, so the order does not
 * change under a press.
 *
 * @param pressings - The pressings with a cover of their own. The list has a
 * limit, so it can leave out the pressing on record, which the record describes.
 * @param own - The cover that the catalog gives the pressing on record. It is
 * that of the album for a pressing with none of its own.
 */
export function coverOptions(
	record: VinylRecord,
	pressings: readonly Pressing[],
	own?: CatalogCover,
	region?: string,
): CoverOption[] {
	const { releaseId, country, releasedOn } = record

	const onRecord = releaseId === undefined ? [] : [{ id: releaseId, country, releasedOn }]

	const byId = new Map<string, Pressing>(
		[...onRecord, ...pressings].map((pressing) => [pressing.id, pressing]),
	)

	const current = record.cover?.kind === 'photo' ? undefined : record.cover

	const held = current && byId.get(current.id)

	const listed = held === undefined || pressings.includes(held) ? pressings : [...pressings, held]

	const covers = [
		held === undefined ? current : undefined,
		...sortPressings(listed, region).map(({ id }): CatalogCover => ({ kind: 'release', id })),
		own,
	].filter((cover) => cover !== undefined)

	// A key that comes again keeps its first place.
	return [...new Map(covers.map((cover) => [cover.id, cover])).values()].map((cover) => ({
		cover,
		lines: coverLines(cover, byId.get(cover.id)),
	}))
}
