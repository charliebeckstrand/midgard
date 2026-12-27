import type { CatalogCover } from '../types'

/** The widths of the copies of a cover that the archive holds, in px. */
export type CoverSize = 250 | 500 | 1200

/** The address of a cover in the Cover Art Archive, at full size when it has no `size`. */
export function coverUrl({ kind, id }: CatalogCover, size?: CoverSize): string {
	const copy = size === undefined ? 'front' : `front-${size}`

	return `https://coverartarchive.org/${kind}/${id}/${copy}`
}
