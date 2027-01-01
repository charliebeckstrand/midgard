import { defineKata } from '../../core/recipe'
import { dan, hannou, kasane, narabi, omote, sen, ugoki } from '../kiso'

const { rounded, travel } = kasane
const { flex } = narabi
const { drag } = hannou
const { focus, ring } = sen
const { rail, scrollbar } = omote
const { duration, ease } = ugoki

/**
 * The move of the close button and the step bar to the next photo. It has the
 * time and the curve of `motion.step` (Motion `easeOut`).
 */
const stepTransition =
	'transition-[inset] duration-250 ease-[cubic-bezier(0,0,0.58,1)] motion-reduce:transition-none'

/**
 * The image in a thumbnail button. The image takes the radius itself. A clip of
 * the button instead leaves rough corners on the dim thumbnails.
 */
const image = 'block size-full rounded-[inherit] object-cover'

// A flight transforms both boxes from the top left corner.
const slot = [
	flex.row,
	// biome-ignore lint/plugin/no-physical-side: the flight math scales the slot from its top left corner
	'absolute inset-y-0 w-full origin-top-left justify-center overflow-clip',
]
// biome-ignore lint/plugin/no-physical-side: the raise math scales the photo from its top left corner
const photo = 'block h-auto origin-top-left bg-cover bg-center will-change-transform'
const controls = 'pointer-events-none absolute inset-0 *:pointer-events-auto'

/** The timing of the flight of the photo, which the scrim fade shares. */
const raise = { duration: duration[300], ease: ease.out }

/**
 * The space around the photo, on the slots and on the layer of the controls.
 * With controls (`chrome`), the block space holds the edge, a button, and the
 * gap between the button and the photo, so a tall photo leaves room for them.
 */
const frame = {
	base: 'px-4 sm:px-16',
	chrome: { true: dan.space.lightbox.frame, false: 'py-4 sm:py-16' },
}

// A short screen puts the buttons beside the photo.
const detailButton =
	'absolute top-[calc(var(--photo-start)-3rem)] [@media(max-height:500px)]:top-(--photo-start)'

export const k = defineKata(
	{
		slots: {
			root: 'absolute inset-0 outline-hidden',
			/**
			 * The thumbnail button. The reader presses it to raise the photo. The image
			 * fills it and takes its radius, so a size class on the button crops the
			 * photo. A thumbnail that does not load is a placeholder with the same box,
			 * and it is not `interactive`. A photo with a size (`sized`) gives the
			 * aspect ratio through `--lightbox-aspect`, so the placeholder keeps it with
			 * no image. A photo with none gets a square box, because the server cannot
			 * know its aspect ratio. The box then stays the same when the thumbnail
			 * loads or fails. The auto height clears the line height of `Placeholder`.
			 */
			trigger: {
				base: ['relative block h-auto overflow-hidden', rounded.lg],
				sized: { true: 'aspect-(--lightbox-aspect)', false: 'aspect-square' },
				interactive: {
					true: ['cursor-zoom-in data-disabled:cursor-default', focus.ring],
					false: '',
				},
				slots: {
					/** The placeholder over a thumbnail that loads. */
					placeholder: 'absolute inset-0 size-full rounded-[inherit]',
					image: {
						base: image,
						/**
						 * The thumbnail of the photo that the viewer shows. The photo flies from
						 * this box and back to it, so the box stays empty while the photo is up.
						 * A thumbnail that loads is clear too, under its placeholder.
						 */
						raised: { true: 'opacity-0', false: '' },
					},
				},
			},
			/**
			 * A layer that a swipe to close fades: one holds the scrim, and one holds
			 * the controls. It has a layer of its own, so the fade paints nothing.
			 */
			dim: 'pointer-events-none absolute inset-0 will-change-[opacity]',
			/**
			 * The dark scrim behind the photo. It does not follow the color scheme. On a
			 * blurred page, it lets more of the page through.
			 */
			backdrop: {
				base: 'absolute inset-0',
				blurred: { true: 'bg-zinc-950/80', false: 'bg-zinc-950/90' },
			},
			/**
			 * The blur of the page behind the scrim, on a layer of its own under the
			 * scrim. A `backdrop-filter` sees only the paint inside the nearest ancestor
			 * with an opacity below 1. Thus the layer is not in the layer that a swipe
			 * fades. The layer fades in and out with the scrim. The blur radius does not
			 * change, because a change of radius blurs the page again in each frame.
			 */
			blur: 'pointer-events-none absolute inset-0 backdrop-blur-lg',
			/**
			 * The stage takes each press, so a swipe can start on any part of it. While
			 * the photo leaves its place, in a swipe to close and in the return to its
			 * thumbnail, the stage is raised above the controls, so the photo moves over
			 * them.
			 */
			stage: 'absolute inset-0 touch-none select-none data-raised:z-10',
			/**
			 * The row of slots that a swipe moves. It is a layer of its own, so a swipe
			 * moves the painted photos and does not paint them again.
			 */
			track: 'absolute inset-0 will-change-transform',
			/**
			 * The box of one photo. A slot is the size of the stage, and a slot next to
			 * the current one sits one stage width and one gap to its side. The slot
			 * clips the photo, so it is the clip of a flight (see `useLightboxPose`).
			 * It takes the space of the `frame` around the photo.
			 */
			slot: {
				base: [slot, frame.base],
				chrome: frame.chrome,
			},
			/**
			 * The photo. It takes its aspect ratio from its `width` and `height`, and it
			 * shrinks to fit the slot. Its transform origin is the top left corner,
			 * which the raise math expects.
			 */
			photo: [photo, 'max-h-full w-auto max-w-full'],
			/**
			 * The layer of the controls. It is a size container with the space of a slot,
			 * so the controls can find the box of the photo from its size (see
			 * `LightboxStage`). Only the controls take a press.
			 */
			controls: {
				base: [controls, '@container-size', frame.base],
				chrome: frame.chrome,
			},
			/** The track stays full size. Only the resting box of the photo changes. */
			detail: {
				slots: {
					root: [
						'dark absolute inset-0 text-zinc-50 outline-hidden scheme-dark [--surface-fill:var(--color-zinc-950)]',
						'[--photo-start:calc(env(safe-area-inset-top)+clamp(3.5rem,7dvh,4.75rem))]',
						'[--photo-size:min(100vw_-_2.5rem,44dvh,27.5rem)]',
						'[@media(max-height:500px)]:[--photo-start:max(.75rem,env(safe-area-inset-top))]',
						'[@media(max-height:500px)]:[--photo-size:min(100vw_-_2.5rem,37dvh)]',
						'[--detail-width:min(100vw_-_2.5rem,max(var(--photo-size),20rem))]',
						'[&:has([data-zoomed])_[data-slot=lightbox-details]]:invisible',
					],
					backdrop: 'absolute inset-0 bg-linear-to-b from-zinc-950/85 to-zinc-950/98 to-70%',
					slot: [slot, 'items-start pt-(--photo-start)'],
					photo: [photo, 'aspect-square w-(--photo-size) object-cover'],
					controls,
					close: [detailButton, 'end-[calc((100%_-_var(--detail-width))/2)]'],
					original: [detailButton, 'start-[calc((100%_-_var(--detail-width))/2)]'],
					fallback: 'absolute inset-x-0 top-(--photo-start) mx-auto aspect-square w-(--photo-size)',
					content:
						'absolute inset-x-0 top-[calc(var(--photo-start)_+_var(--photo-size))] bottom-0 mx-auto flex w-(--detail-width) flex-col pb-[env(safe-area-inset-bottom)]',
				},
			},
			close: {
				closable: {
					/**
					 * The close button with `closable`: one gap above the photo, at its end. A
					 * step moves it to the next photo, with the slide (see `bar`).
					 */
					true: ['absolute end-(--lightbox-side) bottom-(--lightbox-edge)', stepTransition],
					/**
					 * The close button with no `closable`: in the top corner at the end of the
					 * line, and clear until it has the keyboard focus.
					 */
					false: 'absolute end-4 top-4 not-focus-visible:opacity-0',
				},
			},
			/**
			 * The link to the original of the photo: one gap above the photo, at its
			 * start. A step moves it to the next photo, with the slide (see `bar`).
			 */
			original: ['absolute start-(--lightbox-side) bottom-(--lightbox-edge)', stepTransition],
			bar: {
				base: 'absolute inset-x-0 flex justify-center',
				pinned: {
					/**
					 * The row of thumbnails, at the bottom edge of the stage. It does not
					 * move with the photo, so a step or a scrub to a photo of another
					 * height leaves each thumbnail in its place. The frame holds the row,
					 * so a tall photo ends one gap above it.
					 */
					true: 'bottom-4',
					/**
					 * The pill of the step controls, one gap below the photo. A step moves
					 * it to the next photo with the slide, and the move starts with the
					 * slide.
					 */
					false: ['top-(--lightbox-edge)', stepTransition],
				},
			},
			/**
			 * The pill that holds the previous button, the count, and the next button.
			 * It does not follow the color scheme, and the buttons take its text color.
			 * Forced colors keep the alpha of a fill, so the pill takes an opaque
			 * `Canvas` there, and the photo does not show through it.
			 */
			pill: {
				base: [
					flex.row,
					'rounded-full bg-zinc-800/80 p-1 text-zinc-100 ring-white/10',
					'forced-colors:bg-[Canvas]',
					...ring.line[1].outset,
				],
				/**
				 * A pill that a swipe along the line moves the photos from. It takes the
				 * touch rule of each surface that a finger drags along one axis
				 * (`hannou.drag.horizontal`). The modal overlay of the viewer takes each
				 * pan of the page, so no swipe on the pill pans.
				 */
				swipe: { true: [...drag.horizontal, 'select-none'], false: '' },
			},
			/**
			 * The row of thumbnails that `thumbnails` shows in place of the pill. It has
			 * the height of the pill. It is a rail, so it scrolls along the line when the
			 * thumbnails do not fit, and the edge with more thumbnails behind it fades.
			 * The padding and the gap hold the ring of the current thumbnail
			 * (`thumbnail.mark`), which extends 4 px past the thumbnail. The scroll box
			 * would clip it at the first and the last thumbnail. The gap is three
			 * times the width of the ring, so the space between the ring and the next
			 * thumbnail is equal to the space between the ring and its own thumbnail.
			 */
			thumbnails: {
				base: [
					...rail,
					'flex max-w-full gap-1.5 scroll-smooth p-1 motion-reduce:scroll-auto',
					...scrollbar.hidden,
				],
				/**
				 * A row that a press scrubs along the line. It keeps only the pans along
				 * the block axis (`hannou.drag.horizontal`), so a finger does not pan the
				 * row along the line, and a wheel still scrolls it. The row is a scroll
				 * container, so the overlay does not take its pans. The scroll lock of
				 * the overlay keeps a pan across the row off the page.
				 */
				scrub: { true: [...drag.horizontal, 'select-none'], false: '' },
			},
			thumbnail: {
				/**
				 * The button of one thumbnail. It does not follow the color scheme, and it
				 * does not clip, so the ring of the current thumbnail can travel out of it.
				 * The focus ring is inside the image, because the ring of the current
				 * thumbnail holds the place outside it. The focus thus shows on the
				 * current thumbnail too.
				 */
				base: ['relative shrink-0 cursor-pointer', dan.size.lightbox, rounded.md, focus.overlay],
				slots: {
					/**
					 * The box of the image. A thumbnail of a photo that the viewer does not
					 * show is dim, and a hover makes it less dim. A scrim over the image
					 * changes its color for the dim. The thumbnail rests in view, so its
					 * opacity does not change (CONVENTIONS §5.14). The box clips the image
					 * and the scrim with one corner, so no edge of the image shows around the
					 * scrim. The thumbnail of the photo that the viewer shows is solid.
					 */
					clip: {
						base: [
							'absolute inset-0 overflow-hidden rounded-[inherit]',
							'after:pointer-events-none after:absolute after:inset-0 after:bg-zinc-800/70 after:transition-colors hover:after:bg-zinc-800/40',
						],
						current: { true: 'after:bg-transparent hover:after:bg-transparent', false: '' },
					},
					image,
					/**
					 * The ring around the thumbnail of the photo that the viewer shows: a
					 * `Mark` that travels to the next current thumbnail. It is the gap ring
					 * of a mark on an image (`sen.ring.gap`), so a light thumbnail does
					 * not merge into the white ring. It sits in the gap of the row, and
					 * paints over the thumbnails that it crosses while it travels.
					 */
					mark: [
						'rounded-[inherit] bg-transparent dark:bg-transparent',
						...ring.gap,
						'outline-white',
						travel.over,
					],
				},
			},
			step: {
				/** A step button in the pill. */
				base: 'rounded-full',
				/**
				 * A step button at the first or the last photo. It keeps its place, so the
				 * count stays in the center, and it does not show. The browser takes the
				 * focus off a hidden button at once, so the button hides only when it does
				 * not have the focus. The viewer moves that focus to the other step button
				 * before the paint (see `LightboxStage`).
				 */
				ended: { true: 'not-focus:invisible', false: '' },
			},
			count: 'min-w-16 text-center text-sm tabular-nums',
		},
	},
	{
		motion: {
			/** The flight of the photo from its thumbnail to the stage, and back. */
			raise,
			/** The step from one photo to the next. */
			step: { duration: duration[250], ease: ease.out },
			/** The fade of the photo under reduced motion. */
			fade: { duration: duration[200] },
			/**
			 * The fade of the scrim and the controls. It has the timing of the flight,
			 * so the scrim is dark when the photo lands on the stage, and clear when
			 * the photo lands in its thumbnail.
			 */
			scrim: { ...ugoki.overlay, transition: raise },
		},
	},
)
