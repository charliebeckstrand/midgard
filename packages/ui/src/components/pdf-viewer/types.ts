import type { Dispatch, SetStateAction } from 'react'
import type { Color } from '../../core/recipe/colors'
import type { PdfViewerVariants } from '../../recipes/kata/pdf-viewer'

/**
 * A page of a `src` document, as the viewer holds it: a {@link PdfViewerPage}, and the bitmap
 * of its full raster once the page renders.
 *
 * @remarks The bitmap replaces the PNG of the full raster, because the encode was three
 * quarters of the work of a page. A slot with neither `src` nor `bitmap` has not rendered.
 * @internal
 */
export type PdfViewerSlot = PdfViewerPage & {
	bitmap?: ImageBitmap
	/**
	 * The page label that the document prints, such as `iv` for a preface. The viewer names the
	 * page from it in the language of the reader, such as "Page iv".
	 */
	printedLabel?: string
}

/**
 * Where the thumbnails of a {@link PdfViewer} are: a `rail` pinned beside the
 * page, or a `sheet` that the toolbar opens.
 */
export type PdfViewerThumbnailLayout = 'rail' | 'sheet'

/** A pre-rendered page supplied to {@link PdfViewer}: its image source plus optional thumbnail, label, and intrinsic size. */
export type PdfViewerPage = {
	/** Stable key. Falls back to the array index when omitted. */
	id?: string | number
	/** Image source for the rendered page. */
	src: string
	/** Optional smaller image for the thumbnail sidebar. Falls back to `src`. */
	thumbnail?: string
	/**
	 * Optional accessible label for the page. Falls back to `Page N`, in the language of the
	 * reader.
	 *
	 * @remarks A viewer with a `src` names each page from the page label that the document
	 * prints, such as `Page iv`, in the language of the reader.
	 */
	label?: string
	/** Intrinsic width in pixels. Sizes the viewport before the image loads. */
	width?: number
	/** Intrinsic height in pixels. Sizes the viewport before the image loads. */
	height?: number
	/**
	 * Intrinsic page width in PDF user-space units (points, 1/72"), as printed.
	 * It is distinct from {@link PdfViewerPage.width}, which is the rasterized
	 * image's pixels.
	 *
	 * @remarks Set by the `src` rasterizer from the page's own dimensions, independently of
	 * the image it produces. Supply it on pre-rendered pages to enable
	 * `highlightUnit: 'inch'`; a page carrying neither this nor
	 * {@link PdfViewerPage.pointHeight} renders none of its inch-specified highlights.
	 */
	pointWidth?: number
	/** Intrinsic page height in points. See {@link PdfViewerPage.pointWidth}. */
	pointHeight?: number
}

/**
 * Zoom state passed to {@link PdfViewerZoomControls}: the current scale, its setter, the
 * discrete levels to step through, and the fit that the scale multiplies.
 * @internal
 */
export type PdfViewerZoom = {
	value: number
	setValue: Dispatch<SetStateAction<number>>
	/** Discrete zoom levels; in/out steps to the next level above/below `value`. */
	levels: number[]
	/**
	 * The fit that the page takes now: the `fit` of the viewer, or the fit that the reader
	 * selects with the fit-to-width toggle.
	 *
	 * @remarks The `fit` of the viewer also sets how the viewer gets its height. This fit sets
	 * only the width of the page. Thus a press does not change the height of the viewer.
	 */
	fit: PdfViewerFit
	/** The `fit` of the viewer. Reset returns to it. */
	defaultFit: PdfViewerFit
	/** Sets the zoom to 1 under the given fit. */
	fitTo: (fit: PdfViewerFit) => void
}

/**
 * A highlighted region of the document: one box over the page, in the unit named by
 * `highlightUnit`.
 *
 * @remarks Geometry is a plain axis-aligned box, because that is all any of the three
 * things a region does needs. Those three are to paint the fill, take the press, and be
 * scrolled to. A producer holding a quadrilateral (Document Intelligence emits one) reduces
 * it to its bounding box, which needs nothing the viewer knows. The unit conversion is the
 * contrast: it needs the page's own extent, and therefore happens here. If a skewed outline is ever
 * wanted, it widens this one field rather than joining it.
 */
export type PdfViewerHighlight = {
	/** Stable identity. The active-highlight binding and the React key both use it. */
	id: string
	/** 1-based page the region sits on. */
	page: number
	/** Axis-aligned bounding box, origin top-left, in the unit named by `highlightUnit`. */
	rect: PdfViewerHighlightRect
	/**
	 * Accessible name, and what the announcement speaks on activation.
	 *
	 * @remarks Required: a region is a control whenever `onActiveHighlightIdChange` is set,
	 * and a control must have a name (WCAG 4.1.2). It is also the region's whole meaning:
	 * {@link PdfViewerHighlight.color} is decoration and never carries it.
	 */
	label: string
	/**
	 * Decorative paint, from the shared five-color palette.
	 * @defaultValue `'amber'`
	 */
	color?: Color
}

/**
 * One run of text that OCR read off a page, and the box that it sits in. The search of a
 * {@link PdfViewer} reads these.
 *
 * @remarks The run is the unit of the OCR engine: a word, a line, or a paragraph. A match
 * marks the whole box of each run that it touches, so word-level data gives word-level marks.
 * A match in the text that a `src` document holds needs no `data`, and marks its characters.
 * A match can cross from one run to the next run on the same page, because the search joins
 * the runs of a page with a space, in the order of `data`.
 */
export type PdfViewerTextItem = {
	/** 1-based page that the text sits on. */
	page: number
	/** The text of the run. */
	text: string
	/** Axis-aligned bounding box, origin top-left, in the unit named by `highlightUnit`. */
	rect: PdfViewerHighlightRect
}

/**
 * How the search marks its matches on the page, for {@link PdfViewerSearchOptions.highlight}.
 */
export type PdfViewerSearchHighlightOptions = {
	/**
	 * The wash of each match, from the shared five-color palette. The current match takes the
	 * same wash, and a bar under it in a darker rung of the same color.
	 *
	 * @remarks A match has no box edge, and a highlighted region always has one. A match and a
	 * region of the same color therefore stay apart.
	 * @defaultValue 'amber'
	 */
	color?: Color
}

/**
 * Search settings for {@link PdfViewerProps.search}.
 *
 * @remarks Boolean-or-object, as {@link PdfViewerMagnifierOptions} is. The bare `search` is
 * the common case. An object is there for the page that needs a different paint, no paint, or
 * no page turn.
 */
export type PdfViewerSearchOptions = {
	/**
	 * Marks each match on the page. `true` takes the defaults, and an object sets the color.
	 * `false` keeps the count, the steps, and the counts of the thumbnail rail, and paints nothing
	 * on the page.
	 * @defaultValue true
	 */
	highlight?: boolean | PdfViewerSearchHighlightOptions
	/**
	 * Turns to the page of the current match when the query or the step changes.
	 *
	 * @remarks With `false`, the reader turns the pages. The steps still move the current
	 * match, and the page on screen marks the current match when it is there.
	 * @defaultValue true
	 */
	navigate?: boolean
}

/**
 * The size of a page in points (1/72 in), as `PdfViewer` takes it in `pageSize`.
 * The type writes the shape of `Size` again. An alias of `Size` gives the name
 * `Size` in the API reference, and `Size` is not an export.
 */
export type PdfViewerPageSize = { width: number; height: number }

/** One region's box: fractions of the page, inches, or whatever `highlightUnit` names. Origin top-left. */
export type PdfViewerHighlightRect = { x: number; y: number; width: number; height: number }

/**
 * Unit for a {@link PdfViewerHighlight}'s `rect`.
 *
 * The `'fraction'` is `[0, 1]` of the page, the canonical form. It is the only one
 * well-defined for both a rasterized page and a caller's pre-rendered image. It is
 * invariant under zoom, rotation and re-rasterization. `'inch'` is converted against the page's own
 * {@link PdfViewerPage.pointWidth}/{@link PdfViewerPage.pointHeight}. For points, pass
 * `pt / 72`.
 */
export type PdfViewerHighlightUnit = 'fraction' | 'inch'

/**
 * How a page is scaled into the viewport before `zoom` multiplies it.
 *
 * `'page'` fits the whole page and lets the viewer size itself from the page's aspect ratio.
 * `'width'` fits the page width, lets it overflow, and fills the height its container gives
 * it. In a container with no height, it takes its height from the page's aspect ratio.
 */
export type PdfViewerFit = NonNullable<PdfViewerVariants['fit']>

/**
 * How the toolbar's magnifier control behaves.
 *
 * @remarks `'simple'` makes the control a switch: a press turns the loupe off, and the next
 * press turns it on again. `'config'` makes it open a dialog, where the reader sets the
 * power, the lens size and the dwell, and turns the loupe off.
 *
 * Under `'config'` the toolbar control is not a switch, so the dialog holds the off switch.
 * Without it, `'config'` would take away the one thing `'simple'` always offers.
 */
export type PdfViewerMagnifierMode = 'simple' | 'config'

/**
 * How much the loupe magnifies what is under the cursor: 2×, 2.5× or 4×.
 *
 * @remarks A named step rather than a free multiplier. The reader picks one of a fixed set in
 * the config dialog, and a value outside that set has no option to select. The prop and the
 * dialog therefore name the same three powers.
 */
export type PdfViewerMagnifierZoom = 'sm' | 'md' | 'lg'

/**
 * The loupe's diameter: 144, 192 or 240 pixels.
 *
 * @see {@link PdfViewerMagnifierZoom} for why the scale is named and not numeric.
 */
export type PdfViewerMagnifierSize = NonNullable<PdfViewerVariants['diameter']>

/**
 * How long the pointer must rest before the loupe appears: at once, or after 300ms.
 *
 * @remarks A dwell rather than an immediate open. The pointer crosses the page on its way to
 * the toolbar and the thumbnails constantly. A loupe that answered every one of those would
 * be a strobe. Once open it tracks with no delay at all.
 *
 * A finger holds for 300ms at the least, also at `'none'`. A finger that lands to scroll
 * must not open a lens first. After a scroll, the page rests for 120ms at the least before the
 * loupe comes back, also at `'none'`.
 */
export type PdfViewerMagnifierDelay = 'none' | 'default'

/**
 * Hover-loupe settings for {@link PdfViewerProps.magnifier}.
 *
 * @remarks Boolean-or-object. The bare `magnifier` is the common case. An object is there
 * for the page that needs a different power, a different lens, or the dialog, and for the
 * consumer that listens to the changes of the reader.
 *
 * Every setting is a named step rather than a raw number. The config dialog offers a fixed
 * set, and has to show which of them is current. Each setting defaults to the step of the
 * bare `magnifier`, so an object that names none of them gives the same loupe.
 */
export type PdfViewerMagnifierOptions = {
	/**
	 * How the reader reaches these settings from the toolbar.
	 * @defaultValue 'simple'
	 */
	mode?: PdfViewerMagnifierMode
	/**
	 * Whether the loupe starts on.
	 *
	 * @remarks The prop holds until the reader presses the switch, as the three settings do.
	 * Thus a stored {@link PdfViewerMagnifierState} comes back as the reader left it.
	 * @defaultValue true
	 */
	enabled?: boolean
	/**
	 * How much the loupe magnifies what is under the cursor.
	 * @defaultValue 'md'
	 */
	zoom?: PdfViewerMagnifierZoom
	/**
	 * The loupe's diameter.
	 * @defaultValue 'md'
	 */
	size?: PdfViewerMagnifierSize
	/**
	 * How long the pointer must rest before the loupe appears.
	 * @defaultValue 'default'
	 */
	delay?: PdfViewerMagnifierDelay
	/**
	 * Fires when the reader changes the loupe: off or on from the toolbar, and in `'config'`
	 * mode any of the three settings in the dialog.
	 *
	 * @remarks Reports the whole of what the reader owns, not the one field that moved. A
	 * consumer that keeps the preference across sessions stores what arrives, and gives it
	 * back in these options.
	 */
	onValueChange?: (state: PdfViewerMagnifierState) => void
}

/**
 * The loupe as the reader left it: whether it is on, and the three settings they chose.
 *
 * @remarks What {@link PdfViewerMagnifierOptions.onValueChange} reports. A consumer that keeps the
 * reader's preference across sessions stores this and hands it back through
 * {@link PdfViewerProps.magnifier}.
 */
export type PdfViewerMagnifierState = {
	/** Whether the loupe is on. */
	enabled: boolean
	zoom: PdfViewerMagnifierZoom
	size: PdfViewerMagnifierSize
	delay: PdfViewerMagnifierDelay
}
