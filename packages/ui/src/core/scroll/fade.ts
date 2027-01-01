/**
 * The `scroll-fade-inline` and `scroll-fade-block` utilities: the edge fade of
 * a scroll container, on the inline axis and on the block axis.
 * `ui/tailwind.css` loads this plugin with `@plugin`.
 *
 * A mask fades the scrolled content itself, so the fade needs no solid color
 * behind the container. The width of the fade at each edge is a custom
 * property, `--scroll-fade-start` at the start edge of the axis and
 * `--scroll-fade-end` at the end edge.
 *
 * Scroll-driven animations draw the fade, and no script runs. Thus the first
 * paint, also the paint of the server markup, shows the final fade. The scroll
 * position drives the two widths in each frame. The fade at an edge grows over
 * the first 1.5rem of scroll away from that edge. It shrinks over the last
 * 1.5rem of scroll toward it, and it is gone when the content reaches the
 * edge. `--scroll-fade-size` gives another width, for content whose rows are
 * so high that a fade of 1.5rem can fall in the space between two of them.
 *
 * A third animation sets the mask image. When the content fits, the scroll
 * timeline is inactive, so no animation applies and the box has no mask. A
 * mask makes the browser paint the box apart from the page, so a box that fits,
 * such as a short table, paints as before. A box that is not a scroll
 * container also has an inactive timeline, so it shows no fade.
 *
 * The mask image has a full fade at each end. The mask extends past each side
 * by the part of that fade that does not show. At a width of zero, the full
 * fade is outside the box. The edges are logical, and the sides are physical.
 * Thus a right-to-left container swaps the two inline widths. The block axis
 * has no swap, because `ui` sets no vertical writing mode.
 *
 * The scroll padding at each edge of the axis is the width of the fade. Thus
 * an item that the browser scrolls into view, such as a focused item, stops
 * clear of the fade.
 *
 * A browser without scroll-driven animations shows no fade and no scroll
 * padding. A fade that comes from script state arrives after the first paint,
 * so the reader sees it appear.
 */

import type { PluginCreator } from 'tailwindcss/plugin'
import { directionRules } from '../direction/variants.ts'

/** The width of the fade at an edge with content behind it. */
const WIDTH = 'var(--scroll-fade-size, 1.5rem)'

/**
 * The mask image toward `side`: one gradient with a full fade at each end. The
 * gradient does not hold the widths that show, because a keyframe resolves a
 * `var()` once, and those widths change in each frame.
 */
function mask(side: 'right' | 'bottom') {
	return `linear-gradient(to ${side}, transparent, #000 ${WIDTH}, #000 calc(100% - ${WIDTH}), transparent)`
}

/**
 * The length of the mask along the axis, for the fade widths at the two sides.
 * The mask extends past each side by the part of the full fade that does not
 * show.
 */
function maskLength(near: string, far: string) {
	return `calc(100% + 2 * ${WIDTH} - var(${near}) - var(${far}))`
}

/** The offset of the mask along the axis, for the fade width at the near side. */
function maskOffset(near: string) {
	return `calc(var(${near}) - ${WIDTH})`
}

/** The size and the position of the inline mask for the widths at the left and the right. */
function inlineBox(left: string, right: string) {
	return {
		'mask-size': `${maskLength(left, right)} 100%`,
		'mask-position': `${maskOffset(left)} 0`,
	}
}

/** The size and the position of the block mask for the widths at the top and the bottom. */
function blockBox(top: string, bottom: string) {
	return {
		'mask-size': `100% ${maskLength(top, bottom)}`,
		'mask-position': `0 ${maskOffset(top)}`,
	}
}

/**
 * The scroll-driven animations of one axis. Longhands, because Lightning CSS
 * expands the `animation` shorthand with a duration of `0s`. A scroll timeline
 * needs `auto`, the length of its range
 * (https://github.com/parcel-bundler/lightningcss/issues/1012).
 */
function animate(axis: 'inline' | 'block') {
	return {
		'animation-name': `scroll-fade-start, scroll-fade-end, scroll-fade-mask-${axis}`,
		'animation-duration': 'auto',
		'animation-timing-function': 'linear',
		'animation-fill-mode': 'both',
		'animation-timeline': `scroll(self ${axis})`,
		'animation-range': `0 ${WIDTH}, calc(100% - ${WIDTH}) 100%, normal`,
		// A focused item that the browser scrolls into view stops clear of the
		// fade at each edge.
		[`scroll-padding-${axis}`]: WIDTH,
	}
}

/**
 * The test for scroll-driven animations.
 *
 * @fallback scroll-driven-animations until enhanced
 */
const SCROLL_TIMELINE = '@supports (animation-timeline: scroll())'

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addBase, addUtilities }) => {
	// A registered length interpolates in an animation. An unregistered custom
	// property flips at the midpoint.
	addBase({
		'@property --scroll-fade-start': {
			syntax: "'<length>'",
			inherits: 'false',
			'initial-value': '0px',
		},
		'@property --scroll-fade-end': {
			syntax: "'<length>'",
			inherits: 'false',
			'initial-value': '0px',
		},
		'@keyframes scroll-fade-start': {
			from: { '--scroll-fade-start': '0px' },
			to: { '--scroll-fade-start': WIDTH },
		},
		'@keyframes scroll-fade-end': {
			from: { '--scroll-fade-end': WIDTH },
			to: { '--scroll-fade-end': '0px' },
		},
		// The image of the mask is the same at each point of the scroll. The size
		// and the position of the mask read the two widths.
		'@keyframes scroll-fade-mask-inline': {
			'from, to': { 'mask-image': mask('right') },
		},
		'@keyframes scroll-fade-mask-block': {
			'from, to': { 'mask-image': mask('bottom') },
		},
	})

	addUtilities({
		'.scroll-fade-inline': {
			'mask-repeat': 'no-repeat',
			...inlineBox('--scroll-fade-start', '--scroll-fade-end'),
			...directionRules('rtl', inlineBox('--scroll-fade-end', '--scroll-fade-start')),
			[SCROLL_TIMELINE]: animate('inline'),
		},
		'.scroll-fade-block': {
			'mask-repeat': 'no-repeat',
			...blockBox('--scroll-fade-start', '--scroll-fade-end'),
			[SCROLL_TIMELINE]: animate('block'),
		},
	})
}
