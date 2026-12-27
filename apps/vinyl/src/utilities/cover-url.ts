import type { RecordCover } from '../types'

/** The widths of the copies of a cover that the archive holds, in px. */
export type CoverSize = 250 | 500 | 1200

/** The address of a cover: a copy in the Cover Art Archive of the width `size`, or a photo of the user. */
export function coverUrl(cover: RecordCover, size: CoverSize): string {
	if (cover.kind === 'photo') return cover.url

	return `https://coverartarchive.org/${cover.kind}/${cover.id}/front-${size}`
}
