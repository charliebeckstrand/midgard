/**
 * Overlay kata: the unit of the Overlay primitive. The root slot `base` is the
 * box of the overlay, on the `overlay` rung of the stacking order. The
 * `scoped` axis picks the viewport or a container as its box. The `backdrop`
 * slot is the scrim of an overlay in a container. Its `surface` axis sets the
 * fill: a glass panel takes a denser scrim. An overlay fixed to the viewport
 * paints no scrim. It dims the page itself (`core/overlay/base.ts`).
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
			 * The box of an overlay fixed to the viewport: the full viewport. The browser
			 * keeps a fixed box clear of its own toolbars.
			 */
			false: 'fixed inset-0',
		},
		slots: { backdrop: { base: 'absolute inset-0', surface: backdrop.axis } },
		defaults: { scoped: false },
	},
	{
		motion: overlay,
		/** The travel of the box back to its full height as the on-screen keyboard goes down. It is the tempo of a `fit` panel. */
		fit: ugoki.spring.fit,
		/** The pan of the page on iOS as the on-screen keyboard goes up and down, which the box cancels. */
		pan: ugoki.spring.pan,
	},
)
