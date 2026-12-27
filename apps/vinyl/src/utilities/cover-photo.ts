import type { LightboxPhoto } from 'ui/lightbox'
import type { RecordCover } from '../types'
import type { CoverSize } from './cover-url'
import { coverUrl } from './cover-url'

/** The width and the height of the large copy of a cover, in px. */
const LARGE = 1200

/** The cover of an album for the viewer, with its small copy in the width `thumbnail`. */
export function coverPhoto(cover: RecordCover, title: string, thumbnail: CoverSize): LightboxPhoto {
	return {
		src: coverUrl(cover, LARGE),
		thumbnail: coverUrl(cover, thumbnail),
		alt: `Cover of ${title}`,
		width: LARGE,
		height: LARGE,
	}
}
