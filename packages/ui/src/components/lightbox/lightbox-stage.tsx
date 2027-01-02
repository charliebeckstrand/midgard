'use client'

import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'
import { PresenceContext, useComposedRefs, usePresence } from 'motion/react'
import type { CSSProperties, KeyboardEvent, Ref, SyntheticEvent } from 'react'
import { use, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useOpenComplete } from '../../hooks/use-open-complete'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { keepFocusOnClosePress } from '../../primitives/focus/focus-press'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage } from '../../primitives/intl/intl-messages'
import { Mark, MarkScope } from '../../primitives/mark'
import * as m from '../../primitives/motion/motion-elements'
import { k } from '../../recipes/kata/lightbox'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { scrollNodeWithin } from '../../utilities/scroll-within'
import { whenLanded } from '../../utilities/transition-landed'
import { IconButton } from '../icon-button'
import { LightboxEdgeContext, useLightboxContext } from './context'
import type { LightboxLink } from './lightbox-utilities'
import { PAN_KEY_STEP, ZOOM_KEY_STEP, getThumbnail, placeBeside } from './lightbox-utilities'
import type { LightboxDetails, LightboxThumbnailsOptions, LightboxViewPhoto } from './types'
import type { LightboxPose } from './use-lightbox-pose'
import { useLightboxPose } from './use-lightbox-pose'
import { useLightboxScrub } from './use-lightbox-scrub'
import { useLightboxTrack } from './use-lightbox-track'

/** The place of the photo on view, such as "3 of 10". */
const positionMessage = defineMessage<{ position: number; total: number }>({
	id: 'ui.lightbox.position',
	defaultMessage: '{position, number} of {total, number}',
	description:
		'The place of the photo on view among all the photos, which a screen reader speaks after its description, such as "3 of 10".',
})

/** The names of the viewer and of its controls. @internal */
export type LightboxLabels = {
	viewer: string
	close: string
	previous: string
	next: string
	original: string
}

/** Props for {@link LightboxStage}. @internal */
export type LightboxStageProps = {
	/** The photos that the viewer can show. */
	photos: readonly LightboxViewPhoto[]
	/** The place of the photo in the center, in `photos`. */
	index: number
	/** Shows the photo at another place in `photos`, or closes the viewer with `null`. */
	onIndexChange: (index: number | null) => void
	/** Called when the photo lands in its thumbnail after a close. */
	onReturn: () => void
	/** Called when the photo, the scrim and the edge are at rest after an open. */
	onOpenComplete?: () => void
	details?: LightboxDetails
	labels: LightboxLabels
	/** Whether the viewer shows its close button. */
	closable: boolean
	/** Whether a press on the stage outside the photo closes the viewer. */
	dismissOnBackdrop: boolean
	/** Whether the viewer shows the previous button, the count, and the next button. */
	controls: boolean
	/**
	 * The options of the row of thumbnails that the controls show in place of
	 * the pill, or `null` for the pill.
	 */
	thumbnails: Required<LightboxThumbnailsOptions> | null
	/** Whether a swipe on the pill moves the photos, as a swipe on the stage does. */
	swipeControls: boolean
	/** Whether the page behind the scrim is blurred. */
	blur: boolean
	/** The root of the viewer, which takes the focus when the viewer opens. */
	ref?: Ref<HTMLDivElement>
}

/** The keys that zoom the photo, by the factor of each. */
const ZOOM_KEYS: Readonly<Record<string, number>> = {
	'+': ZOOM_KEY_STEP,
	'=': ZOOM_KEY_STEP,
	'-': 1 / ZOOM_KEY_STEP,
}

/** The arrow keys that pan a zoomed photo, by the direction that each moves the photo. */
const PAN_KEYS: Readonly<Record<string, readonly [number, number]>> = {
	ArrowLeft: [1, 0],
	ArrowRight: [-1, 0],
	ArrowUp: [0, 1],
	ArrowDown: [0, -1],
}

/**
 * Zooms or pans the photo for a key press, and tells whether the key did. `+`
 * and `-` zoom about the center of the stage, and `0` takes the photo back to
 * rest. An arrow key pans a zoomed photo toward the part on its side.
 */
function zoomByKey(key: string, pose: LightboxPose, stage: HTMLElement | null): boolean {
	const factor = ZOOM_KEYS[key]

	if (factor) {
		pose.zoomBy(factor)

		return true
	}

	if (key === '0') {
		pose.unzoom()

		return true
	}

	const pan = PAN_KEYS[key]

	if (!pan || !stage || !pose.zoomed()) return false

	pose.move(pan[0] * PAN_KEY_STEP * stage.clientWidth, pan[1] * PAN_KEY_STEP * stage.clientHeight)

	return true
}

/**
 * The box of the photo in the center, for the controls. The photo shrinks to
 * fit the slot and keeps its aspect ratio, so its height is the least of its
 * own height, the height of the slot, and the width of the slot at its ratio.
 * The layer of the controls is a size container with the space of a slot, so
 * `cqw` and `cqh` give the box of the slot. The edge is one gap past the photo,
 * from the center of the layer, and the side is the space beside the photo on
 * each side of the line.
 */
function controlsFrame(photo: LightboxViewPhoto): CSSProperties {
	const ratio = `${photo.height} / ${photo.width}`

	const height = `min(${photo.height}px, 100cqh, 100cqw * ${ratio})`

	return {
		'--lightbox-edge': `calc(50% + ${height} / 2 + var(--spacing) * 4)`,
		'--lightbox-side': `calc(50% - ${height} / (${ratio}) / 2)`,
	} as CSSProperties
}

/**
 * Puts the current thumbnail in the center of the row, at once by default. It
 * is the ref callback of the row: React attaches a ref in the commit, before
 * the browser paints, so the row paints with the current thumbnail in view.
 * React gives `null` on detach. The `'auto'` behavior scrolls with the
 * `scroll-behavior` of the row.
 */
function centerCurrentThumbnail(row: HTMLDivElement | null, behavior: ScrollBehavior = 'instant') {
	const current = row?.querySelector<HTMLElement>('[aria-current]')

	if (row && current) scrollNodeWithin(row, current, { inline: 'center', behavior })
}

/**
 * Takes the thumbnail off a photo that loaded. A photo with clear parts thus
 * does not show its thumbnail through them.
 */
function dropPlaceholder(event: SyntheticEvent<HTMLImageElement>) {
	event.currentTarget.style.backgroundImage = ''
}

/** The slots of the track: the photo in the center and the photo on each side of it. */
function slotsAround(
	index: number,
	photos: readonly LightboxViewPhoto[],
	link: LightboxLink | null,
) {
	return ([-1, 0, 1] as const).flatMap((offset) => {
		const photo = photos[offset === 0 ? index : placeBeside(photos, index, link, offset)]

		return photo ? [{ offset, photo }] : []
	})
}

/**
 * The photo of a viewer with details, and the image that it raises from. That image keeps its
 * box in the page, and it is hidden while the stage has the photo.
 */
function useStagePhoto(photo: LightboxViewPhoto | undefined, details: LightboxDetails | undefined) {
	// The overlay keeps this stage and its last open props through the return.
	const { thumbnail } = useLightboxContext()

	const [failed, setFailed] = useState<string>()

	const missing = !photo || failed === photo.src

	// Only the first photo belongs to its opener. A new opener can interrupt a return.
	const opener = details?.thumbnail

	const [opening, setOpening] = useState({ opener, src: photo?.src })

	if (opening.opener !== opener) setOpening({ opener, src: photo?.src })

	const source = !missing && photo.src === opening.src ? opener : undefined

	// A photo that does not load shows its thumbnail, and then the fallback.
	const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
		if (!photo) return

		const image = event.currentTarget

		if (photo.thumbnail && image.getAttribute('src') !== photo.thumbnail) {
			image.src = photo.thumbnail
		} else {
			setFailed(photo.src)
		}
	}

	/**
	 * The image that the photo leaves and goes back to. One that left the page shows no part, so
	 * the photo fades in its place (see `thumbnailFrame`).
	 */
	const home = () => (details ? source : thumbnail(photo?.index ?? -1))

	useLayoutEffect(() => {
		if (!source) return

		const previous = source.style.visibility

		source.style.setProperty('visibility', 'hidden')

		return () => {
			source.style.setProperty('visibility', previous)
		}
	}, [source])

	return { home, missing, handleError: details ? handleError : undefined }
}

/** The controls that show and the room that they take around the photo. */
function stageLayout({
	photos,
	closable,
	controls,
	thumbnails,
	swipeControls,
	blur,
	details,
}: LightboxStageProps) {
	const count = photos.length

	const bar = controls && count > 1

	// One photo with an original shows the link above each photo that has one,
	// so the room above stays the same through each step.
	const linked = photos.some((photo) => photo.original !== undefined)

	// A press on the row of thumbnails scrubs it.
	const scrubs = thumbnails?.scrub ?? false

	// A tall photo leaves room above and below it for the controls that show.
	const slots = k({
		chrome: closable || bar || linked,
		blurred: blur,
		closable,
		swipe: swipeControls,
		scrub: scrubs,
		pinned: thumbnails !== null,
	})

	const shared = { count, bar, scrubs, slots }

	if (!details) return { ...shared, layout: slots, trackClass: slots.track, style: undefined }

	return {
		...shared,
		layout: slots.detail,
		trackClass: cn(slots.track, slots.detail.track),
		style: { '--detail-room': details.room ?? '4.25rem' } as CSSProperties,
	}
}

/**
 * The open viewer of a {@link Lightbox}: the blur and the scrim, the photos on their track,
 * and the controls. It renders inside the `Overlay` of the root, which traps
 * the focus, locks the scroll of the page, and closes on Escape.
 *
 * At mount it raises the photo from its thumbnail. When the overlay closes,
 * `AnimatePresence` holds the viewer while it puts the photo back, and the root
 * shows the thumbnail again in the frame that removes the viewer.
 *
 * A press on the stage outside the photo closes the viewer, unless
 * `dismissOnBackdrop` is `false`. `ArrowLeft` and `ArrowRight` step through
 * the photos in the reading order, and so does a swipe on the stage or on the
 * pill of the step buttons. The keys also zoom the photo (see `zoomByKey`), and
 * while the photo is zoomed, the arrow keys pan it and do not step.
 *
 * @internal
 */
export function LightboxStage(props: LightboxStageProps) {
	const {
		photos,
		index,
		onIndexChange,
		onReturn,
		onOpenComplete,
		details,
		labels,
		dismissOnBackdrop,
		thumbnails,
		swipeControls,
		blur,
		ref,
	} = props
	const intl = useIntl()

	const { home, missing, handleError } = useStagePhoto(photos[index], details)

	const [isPresent, safeToRemove] = usePresence()

	const { report } = useOpenComplete(isPresent, undefined, onOpenComplete)

	// `false` when the overlay moves into its portal at rest after hydration. That
	// entrance plays nothing. The context changes after the move, and can do so before
	// the first paint, so the viewer keeps the value of its mount.
	const entrance = use(PresenceContext)?.initial

	const [restore] = useState(() => entrance === false)

	const trackRef = useRef<HTMLDivElement>(null)

	const handleClose = () => onIndexChange(null)

	// The scrim, the corner, and the controls, which a swipe to close fades.
	const backdropRef = useRef<HTMLDivElement>(null)

	const cornerRef = useRef<HTMLDivElement>(null)

	const controlsRef = useRef<HTMLDivElement>(null)

	const stageRef = useRef<HTMLDivElement>(null)

	const edgeRef = useRef<HTMLDivElement>(null)

	const actionsRef = useRef<HTMLDivElement>(null)

	const bodyRef = useRef<HTMLDivElement>(null)

	const [edgeLayer, setEdgeLayer] = useState<HTMLElement | null>(null)

	const setEdge = useComposedRefs(edgeRef, setEdgeLayer)

	const pose = useLightboxPose(
		trackRef,
		() => [backdropRef.current, cornerRef.current, controlsRef.current],
		() => [edgeRef.current, bodyRef.current],
	)

	const visible = missing ? [] : photos

	const track = useLightboxTrack(trackRef, {
		photos: visible,
		index,
		onIndexChange,
		pose,
		// A tap on the stage outside the photo closes the viewer, unless `dismissOnBackdrop` is off.
		onTap: (event) => {
			if (dismissOnBackdrop && !(event.target instanceof HTMLImageElement)) handleClose()
		},
		onDismiss: handleClose,
	})

	// Whether the photo is in its thumbnail, or on its way back to it. The photo
	// starts in its thumbnail, except when the viewer is restored at rest.
	const leaving = useRef(!restore)

	// The return flies from the place of the track. An aside can move the track at that time, so
	// the track, the edge, and the details stay where they paint. `false` lets them go again.
	const holdShift = (hold: boolean) => {
		for (const element of [trackRef.current, edgeRef.current, bodyRef.current]) {
			if (element) element.style.translate = hold ? getComputedStyle(element).translate : ''
		}
	}

	const followPresence = useEffectEvent((present: boolean) => {
		// The viewer opens, or opens again during the return: the photo rises. A
		// reopen stops the return, and the controls show the photo in the center.
		// A close can stop a step or a swipe midway, so the track slides back to
		// rest as the photo rises.
		if (present) {
			if (details) holdShift(false)

			if (leaving.current) {
				pose.raise(home())

				track.settle()
			}

			leaving.current = false

			return
		}

		leaving.current = true

		if (details) holdShift(true)

		track.halt()

		pose.lower(home()).then(() => {
			if (!leaving.current) return

			onReturn()

			safeToRemove?.()
		})
	})

	useLayoutEffect(() => {
		followPresence(isPresent)
	}, [isPresent])

	// The scrim has the timing of the flight, and it also fades when no photo flies. The edge
	// comes out for longer.
	const handleScrimComplete = (definition: unknown) => {
		if (definition !== k.motion.scrim.animate) return

		whenLanded(edgeRef.current, 'translate', () => {
			// The viewer can close, or leave the page, while the edge comes out.
			if (backdropRef.current && !leaving.current) report()
		})
	}

	// The parts of the details own their keys, including those of a field or a list. A zoom hides
	// these parts, so a zoom from one would also lose the focus.
	const ownsKeys = (target: Node) =>
		[actionsRef, edgeRef, bodyRef].some((part) => part.current?.contains(target))

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const target = event.target as Node

		// An overlay that opens from the viewer owns its keys, which React carries up from its portal.
		if (!event.currentTarget.contains(target)) return

		if (ownsKeys(target)) return

		// A key with a modifier is for the browser, such as its own zoom.
		if (hasBrowserModifier(event)) return

		// A swipe asked for the close, so no key moves the photo before the answer.
		if (track.asking()) return

		if (zoomByKey(event.key, pose, stageRef.current)) {
			event.preventDefault()

			return
		}

		const key = logicalArrowKey(event.key, event.currentTarget)

		if (key !== 'ArrowLeft' && key !== 'ArrowRight') return

		event.preventDefault()

		track.step(key === 'ArrowRight' ? 1 : -1)
	}

	const { count, bar, scrubs, slots, layout, trackClass, style } = stageLayout(props)
	// The photos follow `index`, the photo in the center slot, which changes when
	// a slide lands. Each control follows the photo that the viewer goes to
	// instead, so it changes when the slide starts and moves with it.
	const { at } = track

	const aimed = photos[at]

	const previousRef = useRef<HTMLButtonElement>(null)

	const nextRef = useRef<HTMLButtonElement>(null)

	// The step button at the first or the last photo hides when it does not have
	// the focus. Its focus goes to the other step button, so the keyboard keeps
	// its place in the viewer. The effect runs after the commit that shows the
	// other button, and it covers each way to an end: a button, a key, a swipe,
	// and a controlled index.
	useLayoutEffect(() => {
		const focused = document.activeElement

		if (at === 0 && focused === previousRef.current) focusFromInput(nextRef.current)
		else if (at === count - 1 && focused === nextRef.current) focusFromInput(previousRef.current)
	}, [at, count])

	const rowRef = useRef<HTMLDivElement>(null)

	const setRow = useComposedRefs(rowRef, centerCurrentThumbnail)

	const scrub = useLightboxScrub(rowRef, {
		// A scrub that starts on the current thumbnail keeps the zoom of its photo.
		onScrub: (place) => {
			if (place !== at) track.show(place)
		},
		// The row scrolls to the current thumbnail when the scrub ends.
		onEnd: () => centerCurrentThumbnail(rowRef.current, 'auto'),
	})

	const { active: scrubbing } = scrub

	// The thumbnail of the photo that the controls show stays in the center of
	// the row, and the row scrolls to it with its own `scroll-behavior`. A scrub
	// holds the row, so the thumbnail under the pointer does not move. When the
	// focus is in the row, it goes to that thumbnail, so the arrow keys move the
	// focus with the photo.
	useLayoutEffect(() => {
		const row = rowRef.current

		const current = row?.children[at]

		if (!row || !(current instanceof HTMLElement)) return

		if (row.contains(document.activeElement)) focusFromInput(current, { preventScroll: true })

		if (!scrubbing()) scrollNodeWithin(row, current, { inline: 'center' })
	}, [at, scrubbing])

	// A press on the stage, the photo, or the scrim has no focusable target, so
	// the browser moves the focus to `<body>`, and the arrow keys stop. The viewer
	// takes the focus of such a press instead. `tabIndex={-1}` keeps it out of the
	// tab order.
	return (
		<>
			{/* The blur is beside the viewer, not in it. An overlay above dims the
			    viewer with a `filter`, which takes the page from each blur in it. */}
			{blur && (
				<m.div
					{...k.motion.scrim}
					data-slot="lightbox-blur"
					aria-hidden="true"
					className={slots.blur}
				/>
			)}
			<div
				ref={ref}
				data-slot="lightbox"
				// The arrows, the keys, and a swipe of the stage move the mark of the
				// current thumbnail from outside the row.
				data-mark-group=""
				// The stamp drops while the photo goes back to its thumbnail.
				data-open={dataAttr(isPresent)}
				// The page already painted a restored viewer, so its edge does not come out again.
				data-restored={dataAttr(restore)}
				role="dialog"
				aria-modal="true"
				aria-label={labels.viewer}
				tabIndex={-1}
				onKeyDown={handleKeyDown}
				// React carries a click in the portal up the component tree. The viewer
				// stops its own clicks, as each panel does, so a card or a row that holds
				// the `Lightbox` does not take them.
				onClick={(event) => event.stopPropagation()}
				className={layout.root}
				style={style}
			>
				<div ref={backdropRef} className={slots.dim}>
					<m.div
						{...k.motion.scrim}
						onAnimationComplete={handleScrimComplete}
						data-slot="lightbox-backdrop"
						aria-hidden="true"
						className={layout.backdrop}
					/>
				</div>
				{/* The stage takes only the pointer. Escape, the close button, and the
				    arrow keys give each of its actions to the keyboard. */}
				<div ref={stageRef} data-slot="lightbox-stage" {...track.handlers} className={slots.stage}>
					<div ref={trackRef} className={trackClass}>
						{slotsAround(index, visible, track.link).map(({ offset, photo }) => {
							const placeholder = photo.thumbnail && photo.thumbnail !== photo.src

							return (
								// The key is the photo, not its place. A load or a failure of a
								// thumbnail moves the places, and the photo in the center must
								// keep its element.
								<div
									key={photo.index}
									data-offset={offset}
									aria-hidden={ariaAttr(offset !== 0)}
									inert={offset !== 0}
									className={layout.slot}
									// One slot width and one gap for each place from the center.
									style={{ insetInlineStart: `calc(${offset} * (100% + var(--spacing) * 4))` }}
								>
									<img
										data-slot="lightbox-photo"
										src={photo.src}
										alt={photo.alt}
										width={photo.width}
										height={photo.height}
										draggable={false}
										className={layout.photo}
										onError={handleError}
										// The thumbnail is in the cache, so it paints at once under the photo,
										// until the photo loads.
										style={
											placeholder ? { backgroundImage: `url("${photo.thumbnail}")` } : undefined
										}
										onLoad={placeholder ? dropPlaceholder : undefined}
									/>
								</div>
							)
						})}
					</div>
				</div>
				{/* The layers are in the order of Tab: the corner, the edge, and the content. */}
				<div ref={cornerRef} className={slots.dim}>
					<m.div {...k.motion.scrim} className={slots.corner}>
						{details?.actions && (
							<div ref={actionsRef} data-slot="lightbox-actions" className={slots.detail.actions}>
								{details.actions}
							</div>
						)}
						{/* With no `closable`, the button shows only when it has the
						    keyboard focus, so a screen reader and a keyboard always have a
						    way out. */}
						<IconButton
							// The controls of the stage write no field, so a locked scope, such as a
							// submitting form, leaves them live.
							lockable={false}
							variant="bare"
							aria-label={labels.close}
							icon={X}
							onClick={handleClose}
							onMouseDown={keepFocusOnClosePress}
							className={layout.close}
						/>
					</m.div>
				</div>
				{/* What is beside the photo flies with it, so it is not in the controls, which fade. */}
				{details && <div ref={setEdge} className={slots.detail.edge.layer} />}
				<div ref={controlsRef} className={slots.dim}>
					<m.div
						{...k.motion.scrim}
						data-slot="lightbox-controls"
						className={layout.controls}
						style={aimed && controlsFrame(aimed)}
					>
						{details && (
							<>
								{missing && <div className={slots.detail.fallback}>{details.fallback}</div>}
								<div ref={bodyRef} data-slot="lightbox-details" className={slots.detail.content}>
									<LightboxEdgeContext value={edgeLayer}>{details.content}</LightboxEdgeContext>
								</div>
							</>
						)}
						{aimed?.original && (
							<IconButton
								lockable={false}
								variant="solid"
								href={aimed.original}
								target="_blank"
								rel="noopener noreferrer"
								aria-label={labels.original}
								icon={ExternalLink}
								className={layout.original}
							/>
						)}
						{bar && (
							<div className={slots.bar}>
								{thumbnails ? (
									<MarkScope orientation="horizontal">
										<div
											ref={setRow}
											className={slots.thumbnails}
											{...(scrubs ? scrub.handlers : undefined)}
										>
											{photos.map((photo, place) => (
												<button
													key={photo.index}
													type="button"
													aria-current={place === at ? 'true' : undefined}
													// One tab stop: the arrow keys move the focus along the row.
													tabIndex={place === at ? 0 : -1}
													className={slots.thumbnail.base}
													onClick={() => track.go(place)}
												>
													<span className={k({ current: place === at }).thumbnail.clip}>
														<img
															src={getThumbnail(photo)}
															alt={photo.alt}
															draggable={false}
															decoding="async"
															className={slots.thumbnail.image}
														/>
													</span>
													{place === at && <Mark className={slots.thumbnail.mark} />}
												</button>
											))}
										</div>
									</MarkScope>
								) : (
									<div
										className={slots.pill}
										{...(swipeControls ? track.controlHandlers : undefined)}
									>
										<IconButton
											lockable={false}
											ref={previousRef}
											variant="plain"
											color="inherit"
											className={k({ ended: at === 0 }).step}
											aria-label={labels.previous}
											icon={ChevronLeft}
											mirror
											disabled={at === 0}
											onClick={() => track.step(-1)}
										/>
										<span aria-hidden="true" className={slots.count}>
											{intl.formatNumber(at + 1)} / {intl.formatNumber(count)}
										</span>
										<IconButton
											lockable={false}
											ref={nextRef}
											variant="plain"
											color="inherit"
											className={k({ ended: at === count - 1 }).step}
											aria-label={labels.next}
											icon={ChevronRight}
											mirror
											disabled={at === count - 1}
											onClick={() => track.step(1)}
										/>
									</div>
								)}
							</div>
						)}
					</m.div>
				</div>
				{/* A step names the photo and its place, with or without the bar. */}
				{!details && (
					<span aria-live="polite" className="sr-only">
						{[aimed?.alt, intl.formatMessage(positionMessage, { position: at + 1, total: count })]
							.filter(Boolean)
							.join(', ')}
					</span>
				)}
			</div>
		</>
	)
}
