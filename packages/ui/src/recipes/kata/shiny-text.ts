import { kokkaku } from '../kiso'

// ShinyText styles itself inline (a gradient over plain text, which a CSS
// animation moves), so the kata carries the direction of the sweep and the
// skeleton silhouette: the base line of text.
// ShinyText is a `<span>`, so the silhouette is inline too: a `<div>` in a `<p>`,
// a `<button>`, or an `<a>` is not valid HTML. An empty inline-block has no
// width, so `w-full` keeps the line of the block silhouette, to the same cap.
export const k = {
	/**
	 * The classes of each `direction`. The gradient is twice the width of the
	 * text, so a position of -50% puts the shine past the right edge, and 150%
	 * puts it past the left edge. `rest` parks the shine where the sweep starts,
	 * and `run` takes the keyframes that move it to the other edge. The keyframes
	 * are in `ui/tailwind.css`. Each `rtl:` sibling mirrors the sweep, so the
	 * shine moves toward the same logical edge.
	 */
	sweep: {
		start: {
			rest: ['[background-position:-50%_center]', 'rtl:[background-position:150%_center]'],
			run: ['motion-safe:animate-shiny-text', 'rtl:motion-safe:animate-shiny-text-reverse'],
		},
		end: {
			rest: ['[background-position:150%_center]', 'rtl:[background-position:-50%_center]'],
			run: ['motion-safe:animate-shiny-text-reverse', 'rtl:motion-safe:animate-shiny-text'],
		},
	},
	skeleton: { base: [kokkaku.text.base, 'w-full'], inline: true },
} as const
