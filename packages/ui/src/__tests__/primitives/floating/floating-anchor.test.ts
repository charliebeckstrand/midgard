import type { MiddlewareState } from '@floating-ui/react'
import { describe, expect, it } from 'vitest'
import {
	addAnchorName,
	anchorEdges,
	anchorOffsetMiddleware,
	anchoredView,
} from '../../../primitives/floating/floating-anchor'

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

describe('anchorOffsetMiddleware', () => {
	// A `bottom-end` panel holds to the right and the bottom edges of the
	// reference. The fallback of `anchor()` is the point where they meet.
	it('records the offset from the anchor edges, and writes them as the fallback', async () => {
		const reference = document.createElement('button')

		const floating = document.createElement('div')

		const state = {
			x: 130,
			y: 70,
			placement: 'bottom-end',
			strategy: 'absolute',
			rects: {
				reference: { x: 20, y: 40, width: 100, height: 20 },
				floating: { x: 0, y: 0, width: 50, height: 50 },
			},
			elements: { reference, floating },
			platform: {},
		} as unknown as MiddlewareState

		const { data } = await anchorOffsetMiddleware.fn(state)

		expect(data).toEqual({ x: 10, y: 10, edgeX: 'right', edgeY: 'bottom' })

		expect(floating.style.getPropertyValue('--floating-anchor-left')).toBe('120px')

		expect(floating.style.getPropertyValue('--floating-anchor-top')).toBe('60px')
	})
})

describe('anchoredView', () => {
	// A pass with no `hide` data shows the same as a pass with a reference that
	// is not hidden, so it does not render again.
	it('reads a reference with no hide data as not hidden', () => {
		const anchorOffset = { x: 0, y: 4, edgeX: 'left', edgeY: 'bottom' }

		expect(anchoredView({ placement: 'bottom-start', middlewareData: { anchorOffset } })).toBe(
			anchoredView({
				placement: 'bottom-start',
				middlewareData: { anchorOffset, hide: { referenceHidden: false } },
			}),
		)
	})
})

describe('addAnchorName', () => {
	// A menu and a tooltip on one trigger each add a name. The end of one keeps
	// the name of the other.
	it('keeps one entry for each name, and removes only its own', () => {
		const element = document.createElement('button')

		const removeMenu = addAnchorName(element, '--menu')

		addAnchorName(element, '--tooltip')

		addAnchorName(element, '--tooltip')

		expect(element.style.getPropertyValue('anchor-name')).toBe('--menu, --tooltip')

		removeMenu()

		expect(element.style.getPropertyValue('anchor-name')).toBe('--tooltip')
	})
})
