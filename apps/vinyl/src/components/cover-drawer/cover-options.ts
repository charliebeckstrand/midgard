import type { CatalogCover, Pressing, VinylRecord } from '../../types'
import { countryName, sortPressings } from '../../utilities/pressing-text'

/** A cover of the archive to choose, and the lines under it. */
export type CoverOption = {
	cover: CatalogCover
	lines: string[]
}

/** Whether two covers are the same picture of the archive. */
export function sameCover(
	cover: { kind: string; id?: string } | null | undefined,
	other: CatalogCover,
): boolean {
	return cover?.kind === other.kind && cover.id === other.id
}

/** The country and the year of a pressing, each on a line. The cover shows the rest. */
function pressingPlace({ country, releasedOn }: Pressing): string[] {
	const lines = [countryName(country), releasedOn?.slice(0, 4)].filter((line) => line !== undefined)

	return lines.length === 0 ? ['Unknown pressing'] : lines
}

/**
 * The covers to choose from: that of the pressing on record, then those of the
 * other pressings, the country of the reader first. The cover on record can be
 * that of the album, or of a pressing that the list does not hold. It is then the first one.
 */
export function coverOptions(
	record: VinylRecord,
	pressings: readonly Pressing[],
	region?: string,
): CoverOption[] {
	const own = pressings.filter(({ id }) => id === record.releaseId)

	const others = pressings.filter(({ id }) => id !== record.releaseId)

	const options = [...own, ...sortPressings(others, region)].map(
		(pressing): CoverOption => ({
			cover: { kind: 'release', id: pressing.id },
			lines: pressing.id === record.releaseId ? ['This pressing'] : pressingPlace(pressing),
		}),
	)

	const { cover } = record

	if (cover === undefined || cover.kind === 'photo') return options

	return options.some((option) => sameCover(cover, option.cover))
		? options
		: [{ cover: { kind: cover.kind, id: cover.id }, lines: ['Current cover'] }, ...options]
}
