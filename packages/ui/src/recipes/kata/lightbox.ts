import { defineKata } from '../../core/recipe'
import { dan, hannou, kasane, narabi, omote, sen, ugoki } from '../kiso'

const { rounded, travel } = kasane
const { flex } = narabi
const { drag } = hannou
const { focus, ring } = sen
const { rail, scrollbar } = omote
const { duration, ease } = ugoki

/**
 * The move of the link to the original and the step bar to the next photo. It has
 * the time and the curve of `motion.step` (Motion `easeOut`).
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

/**
 * The box of the scrim and of the blur: past each edge of the screen. An overlay
 * above dims the viewer with a filter that blurs 8 px. That blur makes the last
 * pixels of a layer clear, and the page would show through them at the edge.
 */
const bleed = '-inset-6'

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

/** The dark fill of a bare button over a photo, which can have each color. */
const overPhoto = 'bg-zinc-900/90'

/**
 * The close button, in the top corner of the screen at the end of the line. It has
 * no fill over the scrim. It takes the dark colors, because the scrim does not
 * follow the color scheme. A zoomed photo can be under it, so it has a fill then.
 * The zoom also hides the actions, so the button has its full hit area then.
 */
const close = [
	'dark absolute end-4 top-[max(--spacing(4),env(safe-area-inset-top))]',
	'in-[[data-zoomed]~*]:bg-zinc-900/90',
	'in-[[data-zoomed]~*]:[--touch-target-gap-x:initial]',
]

/**
 * The move of the photo and its details that makes room for an aside (see `detail`).
 * The photo takes its flight from the `transform`, so this is a `translate`.
 */
const shift = '[translate:var(--detail-x)] rtl:[translate:calc(-1*var(--detail-x))]'

/** The {@link shift} with its transition. The content has a transition of its own, which also fades it. */
const makeRoom = [
	shift,
	'transition-[translate] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
]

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
			 * A layer that a swipe to close fades: one holds the scrim, one holds the corner,
			 * and one holds the controls. It has a layer of its own, so the fade paints nothing.
			 */
			dim: 'pointer-events-none absolute inset-0 will-change-[opacity]',
			/**
			 * The dark scrim behind the photo. It does not follow the color scheme. On a
			 * blurred page, it lets more of the page through.
			 */
			backdrop: {
				base: ['absolute', bleed],
				blurred: { true: 'bg-zinc-950/80', false: 'bg-zinc-950/90' },
			},
			/**
			 * The blur of the page behind the scrim, on a layer of its own under the
			 * scrim. A `backdrop-filter` sees only the paint inside the nearest ancestor
			 * with an opacity below 1 or a filter. Thus the layer is not in the layer that
			 * a swipe fades. It is also not in the root, because an overlay above dims the
			 * root with a filter (`core/overlay/base.ts`). The layer fades in and out with
			 * the scrim. The blur radius does not change, because a change of radius blurs
			 * the page again in each frame. The layer takes no dim of an overlay above, because
			 * it paints only the page, which has that dim already.
			 */
			blur: ['pointer-events-none absolute backdrop-blur-lg data-page-dim:filter-none', bleed],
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
			/** The layer of the close button and of the actions. Only the buttons take a press. */
			corner: [
				'pointer-events-none absolute inset-0 *:data-[slot=button]:pointer-events-auto',
				dan.gap.touch.lightbox,
			],
			/**
			 * The layer of the controls. It is a size container with the space of a slot,
			 * so the controls can find the box of the photo from its size (see
			 * `LightboxStage`). Only the controls take a press.
			 */
			controls: {
				base: [controls, '@container-size', frame.base],
				chrome: frame.chrome,
			},
			/**
			 * The viewer with details. The photo rests in the middle of the screen, with the
			 * content under it and the edge beside it. An aside is beside them on a wide screen or a
			 * short one. They move to the start to make room for it when it opens. The move is a
			 * `translate`, so the layout of the photo stays the same and the browser does not paint it
			 * again. A zoomed photo fills the screen, so it takes the move back.
			 *
			 * On any other screen an aside is under them and always shows. The photo is then at the top
			 * (`--detail-edge`) from the start, so it flies there in one move. It leaves the aside a
			 * height of `--aside-room`, unless it would then be too small to see.
			 *
			 * The photo and the edge have a fixed ratio, so content that loads does not move
			 * the photo. `--detail-room` is the height of the content that the viewer centers
			 * with the photo. `--edge-open` is the width of the photo and of the edge, as a part of the
			 * photo. On a wide or a short screen, `--edge-rest` is that width while no aside is open.
			 * `--detail-span` is the width that the viewer centers. On a narrow screen it is also the
			 * width of the content, which stays wide with a small photo. `--edge-room` is
			 * the space from the photo to the margin of the page while no aside is beside it.
			 */
			detail: {
				slots: {
					root: [
						'dark absolute inset-0 text-zinc-50 outline-hidden scheme-dark [--surface-fill:var(--color-zinc-950)]',
						'[--detail-edge:calc(env(safe-area-inset-top)+clamp(3.5rem,7dvh,4.75rem))]',
						'lightbox-beside:[--detail-edge:clamp(1rem,7dvh,4.75rem)]',
						'[--edge-open:1.475]',
						'lightbox-beside:[--edge-rest:1.25] lightbox-beside:[--edge-open:1.5]',
						'[--aside-room:0px] has-data-[slot=lightbox-aside]:[--aside-room:12rem]',
						'[--photo-size:min((100vw_-_2.5rem)/var(--edge-open),max(8rem,100dvh_-_2*var(--detail-edge)_-_var(--detail-room)_-_var(--aside-room)),44dvh,27.5rem)]',
						'lightbox-beside:[--photo-size:min(32rem,100dvh_-_2*var(--detail-edge)_-_var(--detail-room),(100vw_-_9.5rem_-_clamp(20rem,33vw,24rem))/var(--edge-open))]',
						'[--photo-start:max(var(--detail-edge),(100dvh_-_var(--photo-size)_-_var(--detail-room))/2)]',
						'not-lightbox-beside:has-data-[slot=lightbox-aside]:[--photo-start:var(--detail-edge)]',
						'[--detail-span:max(var(--edge-open)*var(--photo-size),min(100vw_-_2.5rem,24rem))]',
						'lightbox-beside:[--detail-span:calc(var(--edge-rest)*var(--photo-size))]',
						'[--detail-inset:calc((100%_-_var(--detail-span))/2)]',
						'[--edge-room:calc((100vw_+_var(--detail-span))/2_-_var(--photo-size)_-_1.25rem)]',
						'lightbox-beside:[--aside-width:min(32rem,100vw_-_9.5rem_-_var(--edge-open)*var(--photo-size))]',
						'[--detail-x:0px]',
						'lightbox-beside:[&:has([data-slot=lightbox-aside][data-open]):not(:has([data-zoomed]))]:[--detail-x:calc((var(--aside-width)_+_2.5rem_+_(var(--edge-open)_-_var(--edge-rest))*var(--photo-size))/-2)]',
						'[&:has([data-zoomed])_:is([data-slot=lightbox-actions],[data-slot=lightbox-details],[data-slot=lightbox-edge])]:invisible',
					],
					backdrop: ['absolute bg-linear-to-b from-zinc-950/85 to-zinc-950/98 to-70%', bleed],
					track: makeRoom,
					slot: [slot, 'items-start justify-start ps-(--detail-inset) pt-(--photo-start)'],
					photo: [photo, 'aspect-square w-(--photo-size) object-cover'],
					controls,
					close,
					// A short screen puts the link beside the photo.
					original: [
						'absolute start-(--detail-inset) top-[calc(var(--photo-start)-3rem)]',
						'[@media(max-height:500px)]:top-(--photo-start)',
					],
					fallback: [
						'absolute start-(--detail-inset) top-(--photo-start) aspect-square w-(--photo-size)',
						makeRoom,
					],
					/**
					 * The content, under the photo. With an aside under it, it goes down to the bottom
					 * of the screen.
					 *
					 * It can be a large part of the screen, so it shows only while the scrim is dark. Thus
					 * its text is not over that of the page. It comes in late in the flight to the stage.
					 * It is gone early in a close, and at a third of a swipe to close (`--tuck`).
					 */
					content: [
						'absolute start-(--detail-inset) top-[calc(var(--photo-start)_+_var(--photo-size))] flex w-(--detail-span) flex-col',
						'not-lightbox-beside:has-data-[slot=lightbox-aside]:bottom-0',
						'lightbox-beside:w-(--photo-size)',
						'opacity-[calc(1-3*var(--tuck,0))] in-[[data-slot=lightbox]:not([data-restored])]:starting:opacity-0',
						'in-[[data-slot=lightbox]:not([data-open])]:opacity-0',
						'[--reveal:150ms_ease-out_150ms] in-[[data-slot=lightbox]:is(:not([data-open]),:has([data-carried]))]:[--reveal:75ms_ease-out]',
						shift,
						'[transition:translate_500ms_cubic-bezier(0.22,1,0.36,1),opacity_var(--reveal)] motion-reduce:[transition:opacity_var(--reveal)]',
					],
					/**
					 * The place of what comes out from behind the end edge of the photo. It starts
					 * at that edge and clips there, so its content looks as if it is behind the
					 * photo. The other end has no clip, so the content can come out to `--edge-room`.
					 * It is a size container with the height of the photo.
					 */
					edge: {
						base: [
							'@container-size pointer-events-none absolute start-(--photo-size) bottom-full h-(--photo-size)',
							'[clip-path:inset(0_-100vw_0_0)] rtl:[clip-path:inset(0_0_0_-100vw)]',
							'w-[calc((var(--edge-open)_-_1)*var(--photo-size)_+_1.25rem)]',
							'lightbox-beside:w-[calc((var(--edge-open)_-_1)*var(--photo-size)_+_2.5rem)]',
						],
						slots: {
							/**
							 * The layer of the edge, over the photo. It has the place of the content, and
							 * its origin is the top left corner of the photo, so it moves as the photo does.
							 */
							layer: [
								'pointer-events-none absolute start-(--detail-inset) top-[calc(var(--photo-start)_+_var(--photo-size))] w-(--photo-size) origin-[0_calc(-1*var(--photo-size))]',
								makeRoom,
							],
							/**
							 * The content. It starts behind the photo, and it comes out while the photo
							 * flies to its place, so the two are one motion. With no flight the photo fades
							 * in (`data-fading`), and the content waits for it. A swipe to close puts it back
							 * as far as the finger travels (`--tuck`), with no transition while the finger
							 * holds the photo (`data-carried`). It goes the rest of the way, or comes out
							 * again, while the photo moves, in the time and with the curve of the flight. In a
							 * viewer that the page opened with (`data-restored`), it is out from the first paint.
							 */
							content: [
								'absolute inset-0 [translate:calc(-100%*var(--tuck,0))] rtl:[translate:calc(100%*var(--tuck,0))]',
								'transition-[translate] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
								'in-[[data-slot=lightbox]:not([data-restored])]:starting:[--tuck:1]',
								'in-[[data-slot=lightbox]:has([data-fading])]:invisible in-[[data-slot=lightbox]:has([data-fading],[data-carried])]:transition-none',
								'in-[[data-slot=lightbox]:has([data-fading])]:[--tuck:1]',
								'in-[[data-slot=lightbox]:has([data-raised])]:duration-300 in-[[data-slot=lightbox]:has([data-raised])]:ease-out',
							],
						},
					},
					/**
					 * The buttons for the photo, in the line of the close button and one gap of the row
					 * before its icon.
					 */
					actions: [
						flex.row,
						dan.gap.scale.lg,
						dan.size.button.line,
						dan.space.lightbox.actions,
						'pointer-events-none absolute end-(--actions-end) top-[max(--spacing(4),env(safe-area-inset-top))] *:pointer-events-auto',
					],
					/**
					 * Beside the photo, the aside has the height of the screen, with its content in the
					 * middle. The line of the close button (`--close-line`) stays clear above the
					 * content, and the same space stays clear below it. The space takes no press, so a
					 * press there goes to the stage.
					 */
					aside: {
						base: [
							'lightbox-beside:not-data-open:hidden',
							'pointer-events-none order-last flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]',
							'[--close-line:calc(max(--spacing(4),env(safe-area-inset-top))_+_1.875rem)]',
							'lightbox-beside:absolute lightbox-beside:start-[calc(var(--edge-open)*var(--photo-size)_+_2.5rem)] lightbox-beside:top-[calc(-1*(var(--photo-start)_+_var(--photo-size)))] lightbox-beside:h-dvh lightbox-beside:w-(--aside-width) lightbox-beside:flex-none',
							'lightbox-beside:justify-center lightbox-beside:py-(--close-line)',
						],
						slots: {
							/** The box of the child, with its margins. It shrinks to the room of the aside. */
							content: 'flex min-h-0 flex-col *:pointer-events-auto',
						},
					},
				},
			},
			close: {
				base: close,
				closable: {
					true: '',
					/**
					 * The close button with no `closable` is clear until it has the keyboard
					 * focus. The photo leaves no room for it, so it has a fill.
					 */
					false: [overPhoto, 'not-focus-visible:opacity-0'],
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
