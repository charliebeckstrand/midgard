import type { CatalogCover } from '../types'

/** The widths of the copies of a cover that the archive holds, in px. */
export type CoverSize = 250 | 500 | 1200

/** The address of a copy of a cover in the Cover Art Archive. */
export function coverUrl({ kind, id }: CatalogCover, size: CoverSize): string {
	return `https://coverartarchive.org/${kind}/${id}/front-${size}`
}
