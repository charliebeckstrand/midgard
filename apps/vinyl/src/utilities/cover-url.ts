import type { RecordCover } from '../types'

/** The widths of the small copies of a cover, in px. The app serves these, so the browser keeps them. */
export const THUMBNAIL_SIZES = [250, 500] as const

export type ThumbnailSize = (typeof THUMBNAIL_SIZES)[number]

/** The widths of the copies of a cover that the archive holds, in px. */
export type CoverSize = ThumbnailSize | 1200

/**
 * The address of a cover in the width `size`, or that of a photo of the user.
 * The large copy comes from the Cover Art Archive itself, because only the
 * viewer shows it.
 */
export function coverUrl(cover: RecordCover, size: CoverSize): string {
	if (cover.kind === 'photo') return cover.url

	const { kind, id } = cover

	return size === 1200
		? `https://coverartarchive.org/${kind}/${id}/front-1200`
		: `/covers/${kind}/${id}/${size}`
}
