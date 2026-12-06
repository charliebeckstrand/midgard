// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { anchorEdges } from '../../../primitives/floating/floating-anchor'

/**
 * The edges of the reference that an anchored panel holds to. The side gives
 * the edge on its axis, and the alignment gives the edge on the other axis. A
 * `top` or a `bottom` panel aligns its start to the right edge in RTL, as in
 * floating-ui.
 */
describe('anchorEdges', () => {
	it.each([
		['bottom', false, 'center', 'bottom'],
		['bottom-start', false, 'left', 'bottom'],
		['bottom-end', false, 'right', 'bottom'],
		['top', false, 'center', 'top'],
		['bottom-start', true, 'right', 'bottom'],
		['top-end', true, 'left', 'top'],
		['right', false, 'right', 'center'],
		['left-start', true, 'left', 'top'],
		['right-end', false, 'right', 'bottom'],
	] as const)('gives %s (rtl %s) the edges %s and %s', (placement, rtl, edgeX, edgeY) => {
		expect(anchorEdges(placement, rtl)).toEqual({ edgeX, edgeY })
	})
})
