import type { LightboxPhoto } from 'ui/lightbox'
import type { RecordCover } from '../types'

/** The width and the height of the large copy of a cover, in px. */
const LARGE = 600

/** The cover of an album for the viewer. `trigger` is the copy that opens it: the small one by default. */
export function coverPhoto(
	{ url, thumbnail }: RecordCover,
	title: string,
	trigger: 'url' | 'thumbnail' = 'thumbnail',
): LightboxPhoto {
	return {
		src: url,
		thumbnail: trigger === 'url' ? url : thumbnail,
		alt: `Cover of ${title}`,
		width: LARGE,
		height: LARGE,
	}
}
