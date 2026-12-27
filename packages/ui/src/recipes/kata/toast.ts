/**
 * Toast kata: the unit of the `<Toast>` stack. The root slot `base` is the fixed
 * viewport, `scroll` is the stack in it, `item` pads each toast on its `edge`,
 * and `card` is the width of a toast. `position` is a responsive axis of the
 * viewport and the stack. The motion configs are extras.
 */
import { defineKata } from '../../core/recipe'
import { dan, narabi, sou, ugoki } from '../kiso'

const { flex, overscroll } = narabi
const { duration, panel, spring } = ugoki

/** The scroll of a corner stack, which takes the width of its cards. */
const corner = 'w-fit [--ui-toast-card:var(--ui-toast-width)]'

/** The scroll of a full-edge stack, which fills the viewport, as its cards do. */
const edge = 'w-full [--ui-toast-card:100%]'

/**
 * The padding of the stack at each end of the screen. The stack keeps clear of the
 * notch and the home indicator in a page with `viewport-fit=cover`. Elsewhere each
 * inset is zero, and the padding is 1rem.
 *
 * The scroll clips, so it holds the padding of its own edge: a toast then slides in
 * from the edge of the screen, and not from a line in the page. The scroll takes
 * presses, so the viewport, which takes none, holds the padding of the other edge.
 */
const inset = {
	top: 'pt-[max(--spacing(4),env(safe-area-inset-top))] pb-0',
	bottom: 'pt-0 pb-[max(--spacing(4),env(safe-area-inset-bottom))]',
} as const

/**
 * The classes of each `position` of the viewport and of the stack in it,
 * which also sets the width of its cards. A bottom stack reverses its order,
 * so the newest toast is at the edge. Each value writes the same properties,
 * so a breakpoint replaces each one.
 *
 * A physical corner places the viewport with its insets. A `start` or `end`
 * corner spans the viewport across the screen and aligns the stack to the
 * logical edge, so the CSS resolves the corner in both renders, and no script
 * reads the direction first. The viewport takes no press, so its width does
 * not matter to the page.
 */
const position = {
	viewport: {
		// biome-ignore-start lint/plugin/no-physical-side: each of these positions names a physical corner or edge
		'top-right': [inset.bottom, 'justify-start items-stretch left-auto right-0'],
		'top-left': [inset.bottom, 'justify-start items-stretch left-0 right-auto'],
		'bottom-right': [inset.top, 'justify-end items-stretch left-auto right-0'],
		'bottom-left': [inset.top, 'justify-end items-stretch left-0 right-auto'],
		top: [inset.bottom, 'justify-start items-stretch left-0 right-0'],
		bottom: [inset.top, 'justify-end items-stretch left-0 right-0'],
		'top-start': [inset.bottom, 'justify-start items-start left-0 right-0'],
		'top-end': [inset.bottom, 'justify-start items-end left-0 right-0'],
		'bottom-start': [inset.top, 'justify-end items-start left-0 right-0'],
		'bottom-end': [inset.top, 'justify-end items-end left-0 right-0'],
		// biome-ignore-end lint/plugin/no-physical-side: each of these positions names a physical corner or edge
	},
	scroll: {
		'top-right': [corner, inset.top, 'flex-col'],
		'top-left': [corner, inset.top, 'flex-col'],
		'bottom-right': [corner, inset.bottom, 'flex-col-reverse'],
		'bottom-left': [corner, inset.bottom, 'flex-col-reverse'],
		top: [edge, inset.top, 'flex-col'],
		bottom: [edge, inset.bottom, 'flex-col-reverse'],
		'top-start': [corner, inset.top, 'flex-col'],
		'top-end': [corner, inset.top, 'flex-col'],
		'bottom-start': [corner, inset.bottom, 'flex-col-reverse'],
		'bottom-end': [corner, inset.bottom, 'flex-col-reverse'],
	},
} as const

export const k = defineKata(
	{
		base: [sou.toast, flex.col, 'fixed top-0 bottom-0 px-4', 'pointer-events-none'],
		responsive: { position: position.viewport },
		slots: {
			scroll: {
				base: [
					flex.col,
					'max-h-full overflow-y-auto',
					overscroll.contain,
					dan.size.toast.width,
					// The padding of a stack with no toast is on the page, so it takes no press.
					'pointer-events-auto empty:pointer-events-none',
				],
				responsive: { position: position.scroll },
			},
			/**
			 * The item of each toast, padded by the gap on the side that faces the next
			 * toast. The gap steps with the density. When the time of a toast is up, the
			 * exit animates the padding to 0, so the neighbors slide in. Under reduced
			 * motion, the toast fades and keeps its padding. The padding is a class, so
			 * the exit starts from its computed length.
			 */
			item: {
				base: dan.gap.toast,
				edge: { top: 'pb-(--toast-gap)', bottom: 'pt-(--toast-gap)' },
			},
			// The card is as wide as the stack, which scrolls and thus clips. Under
			// forced colors the outline of the card stays inside its box, so each side
			// of the edge shows.
			card: 'w-(--ui-toast-card) forced-colors:-outline-offset-1',
		},
		defaults: { edge: 'top' },
	},
	{
		/** The slide into view, which is the slide of an overlay panel. */
		motion: panel,
		/** The fade and the collapse of a toast that leaves. */
		dismiss: { duration: duration[150] },
		/** Neighbor re-pack after a dismissal: the FLIP `layout` spring the stack reflows on. */
		spring: spring.reflow,
	},
)
