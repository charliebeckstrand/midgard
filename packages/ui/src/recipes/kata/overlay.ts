/**
 * Overlay kata: the unit of the Overlay primitive. The root slot `base` is the
 * box of the overlay, on the `overlay` rung of the stacking order. The
 * `scoped` axis picks the viewport or a container as its box. The `backdrop`
 * slot is the default scrim. The `content` slot is the box that the
 * content of the overlay lays out in.
 */
import { defineKata } from '../../core/recipe'
import { omote, sou, ugoki } from '../kiso'

const { backdrop } = omote
const { overlay } = ugoki

export const k = defineKata(
	{
		base: sou.overlay,
		scoped: {
			/**
			 * The box of an overlay scoped to a container: the full container.
			 *
			 * It clips what it holds, and it is not a scroll container. A panel waits
			 * outside the box until it slides in. If its overflow reached the container,
			 * the move of the focus into the panel would scroll the container to the
			 * panel, and the slide would run against that scroll.
			 */
			true: 'absolute inset-0 overflow-clip',
			/**
			 * The box of an overlay fixed to the viewport: from the top of the viewport,
			 * as tall as the largest viewport. Thus the backdrop in it also covers the
			 * page under the toolbars and the on-screen keyboard of a phone, and the box
			 * holds all of its paint. iOS paints a part of a child outside a fixed box
			 * only after the box changes, so a backdrop that hung out of a shorter box
			 * showed the page under the keyboard as the keyboard went down.
			 */
			false: 'fixed inset-x-0 top-0 h-lvh',
		},
		slots: {
			backdrop: ['absolute inset-0', backdrop.base],
			/**
			 * The box that the content lays out in. It takes no press, so a press
			 * beside the content goes to the backdrop. Each child of the content box takes
			 * a press.
			 */
			content: {
				base: 'pointer-events-none *:pointer-events-auto',
				scoped: {
					/** The full container. */
					true: 'absolute inset-0',
					/**
					 * The layout viewport, as the box of the overlay was before the box
					 * took the largest viewport. The browser keeps it clear of its own
					 * toolbars. `useOverlayViewportFit` fits it to the keyboard.
					 */
					false: 'fixed inset-0',
				},
			},
		},
		defaults: { scoped: false },
	},
	{ motion: overlay },
)
