/**
 * Side length of the gauge's square SVG `viewBox`, in user units; radius and
 * center derive from it.
 * @internal
 */
export const GAUGE_VIEW_BOX = 36

/**
 * The range of the ring thickness, in user units. The `@minimum` and
 * `@maximum` tags of `strokeWidth` give the same numbers to the docs.
 * @internal
 */
export const GAUGE_STROKE_WIDTH = { min: 1, max: 6 } as const

/**
 * The range of the count of arcs of a ring with `steps`. Past 24 arcs, an arc
 * of the smallest ring is shorter than a gap.
 * @internal
 */
export const GAUGE_STEPS = { min: 2, max: 24 } as const

/**
 * The length of the gap between two arcs, in user units along the ring. It is
 * in user units, so it scales with the ring.
 * @internal
 */
export const GAUGE_STEP_GAP = 2
