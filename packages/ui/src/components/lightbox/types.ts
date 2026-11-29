import type { Size } from '../../utilities/size'

/** One photo of a {@link Lightbox}. */
export type LightboxPhoto = {
	/**
	 * The URL of the photo that the viewer shows. Give a copy no larger than the
	 * screen needs, such as 2048 px on the long side. The browser decodes a
	 * large photo again each time that it paints it, so a large photo makes the
	 * page and the viewer drop frames.
	 */
	src: string
	/**
	 * The URL of the photo at full size, when `src` is a smaller copy. The
	 * viewer then shows a link, one gap above the photo at its start, that opens
	 * the photo at full size in a new tab.
	 */
	original?: string
	/** The text alternative of the photo. The thumbnail and the viewer both use it. */
	alt: string
	/**
	 * The width of the photo, in px. With `height`, it gives the aspect ratio, so
	 * the viewer knows the box of the photo before the photo loads. Without
	 * them, the root reads the size of the thumbnail when it loads, and the
	 * thumbnail is disabled until then. Give both when `thumbnail` is a smaller
	 * copy, because the viewer shows the photo no larger than its size.
	 */
	width?: number
	/** The height of the photo, in px. */
	height?: number
	/**
	 * The URL of a smaller copy of the photo for the thumbnail. The viewer
	 * paints it under the full photo until the full photo loads.
	 *
	 * @defaultValue `src`
	 */
	thumbnail?: string
}

/** The options of the row of thumbnails of a {@link Lightbox}, for its `thumbnails` prop. */
export type LightboxThumbnailsConfig = {
	/**
	 * Lets a press scrub the row: a press that travels along the row shows the
	 * photo of each thumbnail that it comes to, at once, with no slide. The
	 * scrub follows the pointer off the row, and a pointer past an end of the
	 * row stays at that end. The row does not follow the current thumbnail
	 * while the scrub runs, and it scrolls that thumbnail to its center when
	 * the scrub ends. A wheel still scrolls the row during a scrub. A
	 * press that does not travel stays a press of its thumbnail. The row then
	 * takes each touch, so a finger scrubs it and does not scroll it. Set it to
	 * `false` to let a finger scroll the row.
	 * @defaultValue true
	 */
	scrub?: boolean
}

/** How the thumbnail of a photo loaded: its natural size, or `'failed'`. @internal */
export type LightboxLoad = Size | 'failed'

/**
 * A photo that the viewer can show: one with a size, whose thumbnail did not
 * fail. `index` is its place in the `photos` of the root. @internal
 */
export type LightboxViewPhoto = LightboxPhoto & Size & { index: number }
