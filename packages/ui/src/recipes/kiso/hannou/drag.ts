/**
 * The touch rule of a surface that a finger drags along one axis, by its
 * orientation. The surface keeps the pan of the other axis and the pinch zoom
 * of the page. A swipe along the other axis thus scrolls the page from each
 * part of the surface.
 *
 * The browser and the drag read the same intent. At the start of a touch, the
 * browser gives the gesture to a pan only when the touch moves more along the
 * axis of that pan, and it cancels the pointer then. The drag starts only past
 * the distance of a tap, and only when the touch moves more along its own axis
 * (`axisIntent` in `primitives/touch/touch-axis-intent.ts`, which a surface reads
 * through `createAxisGate`). Chromium decides before
 * that distance, so it cannot take a drag that has started. An engine that
 * decides later can still take a swipe that turns in that gap. The drag then
 * ends as a cancel. WebKit on iOS can also scroll the page along the other
 * axis while a drag runs, so the element of the surface cancels the touch
 * moves of the drag: it takes the `ref` of `useTouchAxis`, or
 * `holdTouchScroll`.
 *
 * A surface that drags along both axes, such as a color area or a map, takes
 * `touch-none`, as `grab.default` does. A surface that a finger drags only after
 * a hold takes `grab.hold`, which keeps each pan.
 */
export const drag = {
	/** A drag along the inline axis, such as the thumb of a Slider: the page keeps its vertical pan. */
	horizontal: ['touch-pan-y', 'touch-pinch-zoom'],
	/** A drag along the block axis: the page keeps its horizontal pan. */
	vertical: ['touch-pan-x', 'touch-pinch-zoom'],
	/**
	 * A drag along a bar that lies flat in a narrow box and stands from a
	 * container breakpoint, by the breakpoint, such as a bar beside a plot.
	 * Below the breakpoint, the rule is `horizontal`. From the breakpoint, the
	 * rule is `vertical`. Tailwind adds each `touch-pan-*` class to the pans of
	 * the others, so the standing rule writes the full rule of `vertical` as one
	 * property.
	 */
	standing: {
		sm: ['touch-pan-y', 'touch-pinch-zoom', '@sm:[touch-action:pan-x_pinch-zoom]'],
		lg: ['touch-pan-y', 'touch-pinch-zoom', '@lg:[touch-action:pan-x_pinch-zoom]'],
	},
} as const
