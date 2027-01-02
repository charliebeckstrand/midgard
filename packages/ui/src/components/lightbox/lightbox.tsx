'use client'

import type { ReactNode } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useControllable } from '../../hooks/use-controllable'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages, intlMessages } from '../../primitives/intl/intl-messages'
import { Overlay } from '../../primitives/overlay/overlay'
import { resolveOption } from '../../utilities/resolve-option'
import type { LightboxContextValue } from './context'
import { LightboxContext } from './context'
import { LightboxStage } from './lightbox-stage'
import { getThumbnail, viewablePhotos } from './lightbox-utilities'
import type {
	LightboxClosableOptions,
	LightboxControlsOptions,
	LightboxDetails,
	LightboxLoad,
	LightboxPhoto,
	LightboxThumbnailsOptions,
} from './types'

const messages = defineMessages({
	photos: {
		id: 'ui.lightbox.photos',
		defaultMessage: 'Photos',
		description: 'The name of the photo viewer.',
	},
	previous: {
		id: 'ui.lightbox.previous',
		defaultMessage: 'Previous photo',
		description: 'The name of the button that shows the photo before.',
	},
	next: {
		id: 'ui.lightbox.next',
		defaultMessage: 'Next photo',
		description: 'The name of the button that shows the photo after.',
	},
	original: {
		id: 'ui.lightbox.original',
		defaultMessage: 'Open the original photo',
		description: 'The name of the link that opens the photo at full size in a new tab.',
	},
})

/** The options that `thumbnails` gives as `true`. */
const THUMBNAILS_DEFAULTS: Required<LightboxThumbnailsOptions> = { scrub: true }

/** Props for {@link Lightbox}: the photos, the open photo, and the names of the viewer and its controls. */
export type LightboxProps = {
	/** The photos, in the order that the viewer steps through them. */
	photos: readonly LightboxPhoto[]
	/**
	 * The index of the photo that the viewer shows, controlled. `null` keeps the
	 * viewer closed and controlled.
	 */
	index?: number | null
	/** The index of the photo that the viewer shows first, uncontrolled. */
	defaultIndex?: number
	/**
	 * Fires when the shown photo changes, with the index of the photo that the
	 * viewer shows, or `null` when it closes. The viewer also closes, and reports
	 * `null`, when its photo leaves `photos` or its thumbnail does not load.
	 * With `details`, index zero stays open and shows the fallback instead.
	 */
	onIndexChange?: (index: number | null) => void
	/**
	 * Fires when the viewer is open and at rest: the photo is on the stage, and a
	 * `LightboxEdge` is out from behind it. `onIndexChange` fires before the photo leaves its thumbnail. Use this one for
	 * work that can stop the browser for some frames, such as a step in its history.
	 *
	 * Once per open, and never for a step to another photo. A viewer that is open in the
	 * server render does not report.
	 *
	 * @see {@link DrawerPanelProps.onOpenComplete} for the same contract on a panel.
	 */
	onOpenComplete?: () => void
	/**
	 * Fires when the photo is back in its thumbnail and the viewer is out of the page.
	 * Once per close, and never for an open. A viewer that opens again during the return
	 * does not report the close.
	 *
	 * @see {@link DrawerPanelProps.onCloseComplete} for the same contract on a panel.
	 */
	onCloseComplete?: () => void
	/**
	 * Shows a close button in the top corner of the screen. Without it, the close button
	 * shows only when it has the keyboard focus. With `details` or with
	 * `dismissOnBackdrop` set to `false`, it always shows. Escape, a press
	 * outside the photo, and a swipe up or down (in any direction for one photo)
	 * close the viewer. An object shows the button with its options (see
	 * `LightboxClosableOptions`), such as its accessible name.
	 * @defaultValue false
	 */
	closable?: boolean | LightboxClosableOptions
	/**
	 * Lets a press on the stage outside the photo close the viewer. Set it to
	 * `false` to keep the viewer open on such a press. The close button then
	 * always shows, as with `closable`. Escape and a swipe still close the viewer.
	 * @defaultValue true
	 */
	dismissOnBackdrop?: boolean
	/**
	 * Shows the previous button, the count, and the next button in one pill,
	 * one gap below the photo, when there is more than one photo. With
	 * `thumbnails`, a row of thumbnails takes the place of the pill. Without
	 * them, the arrow keys and a swipe still step. An object shows the pill
	 * with its options (see `LightboxControlsOptions`): a swipe along the pill,
	 * and the accessible names of the step buttons. `true` shows it with the
	 * default of each.
	 * @defaultValue true
	 */
	controls?: boolean | LightboxControlsOptions
	/**
	 * Shows a row of thumbnails of the photos in place of the pill of `controls`.
	 * The row sits at the bottom edge of the viewer, and not below the photo, so
	 * it stays in place when a photo of another height shows. A tall photo ends
	 * one gap above the row. The thumbnail of the photo that the viewer shows is
	 * solid, with a ring that travels to the next current thumbnail (`Mark`), and
	 * the others are dim. A press on a thumbnail slides its photo in from its side, as a
	 * step does, and passes no photo between. The row scrolls when the
	 * thumbnails do not fit, and it keeps the current thumbnail in its center.
	 * A press that travels along the row scrubs it. An object shows the row
	 * with its options (see `LightboxThumbnailsOptions`), and `true` shows it
	 * with the default of each.
	 * @defaultValue false
	 */
	thumbnails?: boolean | LightboxThumbnailsOptions
	/**
	 * Blurs the page behind the scrim. The blur fades in and out with the scrim,
	 * and the scrim lets more of the page through.
	 * @defaultValue true
	 */
	blur?: boolean
	/** The accessible name of the viewer. @defaultValue `'Photos'`, in the language of the reader. */
	'aria-label'?: string
	/** The accessible name of the link that opens the `original` of a photo. @defaultValue `'Open the original photo'`, in the language of the reader. */
	originalLabel?: string
	/**
	 * Content under a single square photo (see `LightboxDetails`). Pass the image of the
	 * control that opened the viewer to raise the photo from there. Without that image the
	 * photo fades. At index zero an empty list shows the fallback and the content.
	 */
	details?: LightboxDetails
	/** The thumbnails (`LightboxTrigger`), in any layout. */
	children?: ReactNode
}

/**
 * Keeps the last open index through the return. A viewer with details also shows index zero
 * with no photo, so it stays open when the photo is missing.
 */
function useShownPhoto(
	{ photos, index: indexProp, defaultIndex, onIndexChange, details: detailsProp }: LightboxProps,
	getLoad: (source: string) => LightboxLoad | undefined,
) {
	const [index, setIndex] = useControllable<number>({
		value: indexProp,
		defaultValue: defaultIndex,
		onValueChange: onIndexChange,
	})

	const details = photos.length <= 1 ? detailsProp : undefined
	const viewable = viewablePhotos(photos, getLoad)

	const current =
		details && index === 0 ? 0 : viewable.find((photo) => photo.index === index)?.index

	const open = current !== undefined

	// The photo of `index` left `photos`, or its thumbnail loaded and gave it no
	// box, so the viewer cannot show it. The viewer closes and reports it, so
	// that the photo does not open by itself when `photos` grows back. A photo
	// whose thumbnail still loads waits.
	const indexPhoto = index === undefined ? undefined : photos[index]

	const gone =
		index !== undefined && !open && (!indexPhoto || getLoad(getThumbnail(indexPhoto)) !== undefined)

	useEffect(() => {
		if (gone) setIndex(null)
	}, [gone, setIndex])

	// The photo on the stage. It holds the last photo through the return, and the
	// thumbnail of that photo stays empty until the photo lands in it.
	const [shown, setShown] = useState<number | null>(open ? current : null)

	if (open && shown !== current) setShown(current)

	// The place of the shown photo among the photos that the viewer can show.
	const position = details && shown === 0 ? 0 : viewable.findIndex((photo) => photo.index === shown)

	// The shown photo left `photos`, so the stage unmounts with no return. Its
	// thumbnail does not stay empty.
	if (shown !== null && position < 0) setShown(null)

	return { open, current, position, shown, setShown, viewable, details, setIndex }
}

/**
 * A viewer for one photo or for a set of photos. Each `LightboxTrigger` in the
 * root shows the thumbnail of a photo. A press on a thumbnail raises its photo
 * from the place of the thumbnail to a modal stage. When the viewer closes, the
 * photo goes back into the thumbnail of the photo on the stage.
 *
 * With more than one photo, the viewer steps through them. The previous and
 * next buttons, `ArrowLeft` and `ArrowRight`, and a swipe on the stage or on
 * the pill of the buttons step in the reading order. With `thumbnails`, a row
 * of thumbnails takes the place of the step buttons, and a press on a
 * thumbnail shows its photo. A press that travels along the row scrubs it
 * (see `LightboxThumbnailsOptions`). Escape, the close button, and a press on the
 * stage outside the photo close the viewer, and the focus goes back to the
 * thumbnail. With `dismissOnBackdrop` set to `false`, a press outside the
 * photo does not close the viewer, and the close button always shows.
 *
 * When the viewer opens, the viewer itself takes the focus, so the keys step
 * and zoom at once. Tab then moves the focus to the close button.
 *
 * A pinch zooms the photo, up to four times its size, and a double tap or a
 * double click zooms into the point that it taps. A double tap on a zoomed
 * photo takes it back to rest. A swipe on a zoomed photo moves it and does
 * not step or close. A step takes the photo back to rest. On the keyboard,
 * `+` and `-` zoom about the center of the stage, and `0` takes the photo back
 * to rest. The arrow keys move a zoomed photo and do not step.
 *
 * The open photo is controlled (`index`/`onIndexChange`) or uncontrolled
 * (`defaultIndex`). Give each photo a `width` and a `height` when they are
 * known, so its box is correct before it loads. Without them, the thumbnail
 * is square, the root reads the size of the thumbnail when it loads, and the
 * thumbnail is disabled until then. A thumbnail that does not load stays as a still placeholder, and the
 * viewer steps over its photo.
 *
 * @example
 * ```tsx
 * <Lightbox photos={photos}>
 *   {photos.map((photo, index) => (
 *     <LightboxTrigger key={photo.src} index={index} className="aspect-square" />
 *   ))}
 * </Lightbox>
 * ```
 *
 * @remarks The raise and the return move the photo only with `transform`
 * through Motion, so the browser does not paint the photo again in each frame.
 * The photo leaves its thumbnail with the radius of the thumbnail, and its
 * corners become square as it rises. The return rounds them again. Under
 * reduced motion, or when the thumbnail is not on the screen, the photo fades
 * in and out on the stage. The viewer renders in the `Overlay` primitive,
 * which traps the focus and locks the scroll of the page.
 */
export function Lightbox(props: LightboxProps) {
	const {
		photos,
		closable = false,
		dismissOnBackdrop = true,
		controls = true,
		thumbnails = false,
		blur = true,
		'aria-label': ariaLabel,
		originalLabel,
		onOpenComplete,
		onCloseComplete,
		children,
	} = props
	const intl = useIntl()

	// The names default to the language of the reader. The close button takes
	// its name also while `closable` is off, because it shows when it has the
	// keyboard focus.
	const closeDefaults: Required<LightboxClosableOptions> = {
		label: intl.formatMessage(intlMessages.close),
	}

	const controlsDefaults: Required<LightboxControlsOptions> = {
		swipe: true,
		previousLabel: intl.formatMessage(messages.previous),
		nextLabel: intl.formatMessage(messages.next),
	}

	const closableOptions = resolveOption(closable, closeDefaults)

	const controlsOptions = resolveOption(controls, controlsDefaults)

	const { previousLabel, nextLabel } = controlsOptions ?? controlsDefaults

	// How each thumbnail loaded, by its URL. A URL can show in more than one photo.
	const [loads, setLoads] = useState<ReadonlyMap<string, LightboxLoad>>(() => new Map())

	const getLoad = (source: string) => loads.get(source)

	const { current, open, position, shown, setShown, viewable, details, setIndex } = useShownPhoto(
		props,
		getLoad,
	)
	const images = useRef(new Map<number, HTMLImageElement>())

	// The thumbnail that the photo lands in. The overlay gives it the focus at
	// the close, as the photo starts back to it. A thumbnail of an earlier open
	// does not count.
	const returnRef = useRef<HTMLElement | null>(null)

	useLayoutEffect(() => {
		if (open) returnRef.current = details?.trigger ?? null
		else if (!details && shown !== null)
			returnRef.current = images.current.get(shown)?.closest('button') ?? null
	}, [open, shown, details])

	// The viewer itself takes the focus when it opens, not its first button. The
	// arrow keys then step at once. The close button can be clear until it has
	// the keyboard focus, so a focus that a script gives it must not show it. A
	// script focus shows the ring in Safari when the last focus did not come
	// from a click, and a tap on iOS does not focus the thumbnail.
	const viewerRef = useRef<HTMLDivElement>(null)

	const context: LightboxContextValue = {
		photos,
		shown,
		current,
		show: setIndex,
		register: (slot, image) => {
			images.current.set(slot, image)

			return () => {
				if (images.current.get(slot) === image) images.current.delete(slot)
			}
		},
		thumbnail: (slot) => images.current.get(slot),
		getLoad,
		record: (source, load) =>
			setLoads((prev) => (prev.has(source) ? prev : new Map(prev).set(source, load))),
	}

	return (
		<LightboxContext value={context}>
			{children}
			<Overlay
				open={open}
				onOpenChange={(next) => {
					if (!next) setIndex(null)
				}}
				onCloseComplete={onCloseComplete}
				backdrop={false}
				dismissOnBackdrop={false}
				initialFocus={() => viewerRef.current}
				returnFocusTo={returnRef}
			>
				{position >= 0 && (
					<LightboxStage
						ref={viewerRef}
						details={details}
						photos={viewable}
						index={position}
						onIndexChange={(next) =>
							setIndex(next === null ? null : (viewable[next]?.index ?? null))
						}
						onReturn={() => setShown(null)}
						onOpenComplete={onOpenComplete}
						// With no press outside the photo to close the viewer, the close
						// button always shows.
						closable={!!details || closableOptions !== null || !dismissOnBackdrop}
						dismissOnBackdrop={dismissOnBackdrop}
						controls={controlsOptions !== null}
						swipeControls={controlsOptions?.swipe === true}
						thumbnails={resolveOption(thumbnails, THUMBNAILS_DEFAULTS)}
						blur={blur}
						labels={{
							viewer: ariaLabel ?? intl.formatMessage(messages.photos),
							close: (closableOptions ?? closeDefaults).label,
							previous: previousLabel,
							next: nextLabel,
							original: originalLabel ?? intl.formatMessage(messages.original),
						}}
					/>
				)}
			</Overlay>
		</LightboxContext>
	)
}
