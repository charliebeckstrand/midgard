import { describe, expect, it } from 'vitest'
import type { MapZoomControlsPlacement } from '../../../modules/map'
import { MapPlat } from '../../../modules/map'
import { getSlot, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { FIXTURE_GEOJSON } from '../../helpers/map-geography'
import { overlappingHitAreas } from '../geometry/helpers/geometry-invariants'

/**
 * The zoom buttons of a map on a coarse pointer. The buttons touch, so their
 * group has the touch pitch: each cell is 44 px on each axis, and the hit area
 * of each button fills its cell. A hit area that went past the group was
 * scrollable overflow. The body of a Drawer on a phone holds a map at its full
 * width, so the group is on the edge of the box. The box scrolled sideways by
 * 3 px.
 *
 * The same box clips each paint past its edge, so the ring of the group is
 * inset. An outset ring lost its outer side on the edge of the box.
 *
 * The page has a touch screen, so the real `(pointer: coarse)` rules of the CSS
 * lay out each case. `floating-ui/map-zoom-controls.test.tsx` holds the presses
 * of a mouse.
 */

/** The coarse floor of `TouchTarget` and of the touch pitch, in px. */
const FLOOR = 44

/** The side of the gutter of the group, and the number of cells on each axis of the group. */
const PLACEMENTS: readonly [MapZoomControlsPlacement, { columns: number; rows: number }][] = [
	['right', { columns: 1, rows: 3 }],
	['top', { columns: 3, rows: 1 }],
]

describe('the zoom buttons of a map on a coarse pointer', () => {
	it.each(PLACEMENTS)('keeps each hit area in its cell of the group at %s', (placement, shape) => {
		const { container } = renderUI(
			<div className="w-100">
				<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} zoom={{ controls: placement }} />
			</div>,
		)

		const group = getSlot(container, 'map-zoom-controls')

		const box = group.getBoundingClientRect()

		expect(box.width).toBeNear(FLOOR * shape.columns, HALF_PIXEL)

		expect(box.height).toBeNear(FLOOR * shape.rows, HALF_PIXEL)

		const areas = [...group.querySelectorAll<HTMLElement>('[data-slot="touch-target"]')]

		expect(areas).toHaveLength(3)

		for (const area of areas) {
			const hit = area.getBoundingClientRect()

			expect(hit.width).toBeNear(FLOOR, HALF_PIXEL)

			expect(hit.height).toBeNear(FLOOR, HALF_PIXEL)

			expect(hit.left).toBeGreaterThanOrEqual(box.left - HALF_PIXEL)

			expect(hit.right).toBeLessThanOrEqual(box.right + HALF_PIXEL)

			expect(hit.top).toBeGreaterThanOrEqual(box.top - HALF_PIXEL)

			expect(hit.bottom).toBeLessThanOrEqual(box.bottom + HALF_PIXEL)
		}

		expect(overlappingHitAreas(group)).toEqual([])
	})

	it('does not make a scroll box at the width of the map scroll sideways', () => {
		const { getByTestId } = renderUI(
			<div className="w-100 overflow-y-auto" data-testid="scroll-box">
				<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} zoom />
			</div>,
		)

		const scrollBox = getByTestId('scroll-box')

		expect(scrollBox.scrollWidth).toBe(scrollBox.clientWidth)
	})

	it('paints the ring of the group inside the group', () => {
		const { container } = renderUI(
			<div className="w-100 overflow-y-auto">
				<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} zoom />
			</div>,
		)

		const shadow = getComputedStyle(getSlot(container, 'map-zoom-controls')).boxShadow

		// The layers of a box-shadow, split on each comma that is not in a color function.
		const layers = shadow.split(/,(?![^(]*\))/).map((layer) => layer.trim())

		// An outset layer with a length that is not zero paints past the box.
		const outside = layers.filter(
			(layer) =>
				!layer.includes('inset') && /\s[1-9][\d.]*px/.test(layer.replace(/\([^)]*\)/g, '')),
		)

		expect(layers.some((layer) => layer.includes('inset'))).toBe(true)

		expect(outside).toEqual([])
	})
})
