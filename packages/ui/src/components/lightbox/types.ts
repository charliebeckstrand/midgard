import type { ReactNode } from 'react'
import type { Size } from '../../utilities/size'

/**
 * The content under a single photo, and the control that opened it. The content can hold
 * a `LightboxEdge` and a `LightboxAside`.
 */
export type LightboxDetails = {
	/** The content under the photo. */
	content: ReactNode
	/**
	 * Icon buttons for the photo, such as its menu, in the corner of the viewer before the close
	 * button. Give each one `variant="flush"`. Tab reaches them first, and then the close button,
	 * the edge, and the content.
	 */
	actions?: ReactNode
	/**
	 * The height of the content, as a CSS length. The viewer keeps it free under the photo,
	 * and centers the photo and the content as one. With a `LightboxAside` under the photo, the
	 * photo is at the top instead.
	 * @defaultValue `'4.25rem'`, the height of a title and a line of text.
	 */
	room?: string
	/** What takes the place of a missing photo. */
	fallback: ReactNode
	/** The image to raise the photo from. A different photo fades on close. */
	thumbnail?: HTMLImageElement
	/** The control that takes focus on close. By default the previous focus returns. */
	trigger?: HTMLElement
}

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
	 * the thumbnail and the viewer know the box of the photo before the photo
	 * loads. Without them, the thumbnail is square, the root reads the size of
	 * the thumbnail when it loads, and the thumbnail is disabled until then. Give both when `thumbnail` is a smaller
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

/** The options of the close button of a {@link Lightbox}, for its `closable` prop. */
export type LightboxClosableOptions = {
	/**
	 * The accessible name of the close button.
	 * @defaultValue `'Close'`, in the language of the reader.
	 */
	label?: string
}

/** The options of the step controls of a {@link Lightbox}, for its `controls` prop. */
export type LightboxControlsOptions = {
	/**
	 * Lets a swipe along the pill of the controls step, as a swipe on the photo
	 * does. The photos follow the finger, so the reader sees the photo that the
	 * swipe goes to before the lift. A press on a step button that does not
	 * travel stays a press of the button, and a finger that swipes across the
	 * pill steps nothing. It has no effect with `thumbnails`, because the row
	 * of thumbnails scrolls.
	 * @defaultValue true
	 */
	swipe?: boolean
	/**
	 * The accessible name of the button that shows the photo before.
	 * @defaultValue `'Previous photo'`, in the language of the reader.
	 */
	previousLabel?: string
	/**
	 * The accessible name of the button that shows the photo after.
	 * @defaultValue `'Next photo'`, in the language of the reader.
	 */
	nextLabel?: string
}

/** The options of the row of thumbnails of a {@link Lightbox}, for its `thumbnails` prop. */
export type LightboxThumbnailsOptions = {
	/**
	 * Lets a press scrub the row: a press that travels along the row shows the
	 * photo of each thumbnail that it comes to, at once, with no slide. The
	 * scrub follows the pointer off the row, and a pointer past an end of the
	 * row stays at that end. The row does not follow the current thumbnail
	 * while the scrub runs, and it scrolls that thumbnail to its center when
	 * the scrub ends. A wheel still scrolls the row during a scrub. A
	 * press that does not travel stays a press of its thumbnail. The row then
	 * keeps only the pans across the line, so a finger scrubs it and does not
	 * scroll it, and a finger that swipes across the row scrubs nothing.
	 * Escape and the context menu of a mouse end a scrub at the photo that it
	 * showed last, and the viewer stays open. Set it to `false` to let a finger
	 * scroll the row.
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
