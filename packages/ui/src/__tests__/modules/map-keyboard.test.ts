// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { moveCursor, stepNearest } from '../../modules/map/engine/map-keyboard/cursor'
import type { MapStop } from '../../modules/map/engine/map-keyboard/stops'
import { mapStops } from '../../modules/map/engine/map-keyboard/stops'
import type { LngLat } from '../../modules/map/engine/types'

/** A region stop at a frame position, the shape the plat assembles. */
function region(index: number, x: number, y: number): MapStop {
	return { target: { kind: 'region', index }, at: { x, y } }
}

/** An overlay stop at a frame position. */
function entry(id: string, x: number, y: number, stop = 0): MapStop {
	return { target: { kind: 'entry', id, stop }, at: { x, y } }
}

/** Three stops in a west-to-east row, the shape the module's own fixture projects to. */
const ROW = [region(0, 0, 0), region(1, 10, 0), region(2, 20, 0)]

/** Two stops stacked north to south; frame y grows downward, so index 1 is south. */
const COLUMN = [region(0, 0, 0), region(1, 0, 10)]

describe('mapStops', () => {
	const project = (at: LngLat) => ({ x: at[0], y: at[1] })

	const NONE: ReadonlySet<string> = new Set()

	it('lists the regions first, then the overlays', () => {
		// Regions lead so Home and End read as the geography's own ends, and the
		// marks drawn over it follow.
		const stops = mapStops(
			[
				[0, 0],
				[10, 0],
			],
			[{ id: 'depot', stopsAt: () => [[5, 5]] }],
			NONE,
			project,
		)

		expect(stops.map((stop) => stop.target)).toEqual([
			{ kind: 'region', index: 0 },
			{ kind: 'region', index: 1 },
			{ kind: 'entry', id: 'depot', stop: 0 },
		])

		expect(stops[2]?.at).toEqual({ x: 5, y: 5 })
	})

	it('keeps a region index aligned with the features when an earlier one drops', () => {
		// The first region has no centroid, so it is not a stop, but the second
		// must still report index 1, the index the layers draw it at.
		const stops = mapStops([null, [10, 0]], [], NONE, project)

		expect(stops).toHaveLength(1)

		expect(stops[0]?.target).toEqual({ kind: 'region', index: 1 })
	})

	it('leaves out a stop the projection has no image for', () => {
		// The US composite drops points outside its insets; the cursor must never
		// land where the map draws nothing.
		const dropped = mapStops(
			[[0, 0]],
			[{ id: 'far', stopsAt: () => [[99, 99]] }],
			NONE,
			(at: LngLat) => (at[0] > 50 ? null : { x: at[0], y: at[1] }),
		)

		expect(dropped).toHaveLength(1)

		expect(dropped[0]?.target).toEqual({ kind: 'region', index: 0 })
	})

	it('leaves out a stop at null and keeps the ordinals after it', () => {
		// A part of a shared summary that another set draws: the stop of that set
		// stands for it, and the dots after it still report their own index.
		const stops = mapStops(
			[],
			[
				{
					id: 'depots',
					stopsAt: () => [null, [5, 5]],
				},
			],
			NONE,
			project,
		)

		expect(stops.map((stop) => stop.target)).toEqual([{ kind: 'entry', id: 'depots', stop: 1 }])
	})

	it('places a frame point as it is, without the projection', () => {
		// A line gives the middle of its drawn line as a frame point, which no
		// position names. The projection would drop it here.
		const stops = mapStops([], [{ id: 'leg', stopsAt: () => [{ x: 99, y: 3 }] }], NONE, () => null)

		expect(stops).toEqual([{ target: { kind: 'entry', id: 'leg', stop: 0 }, at: { x: 99, y: 3 } }])
	})

	it('leaves out an overlay that has registered no stop yet', () => {
		// A mark whose geometry has not landed answers with the empty list, which is
		// the one way that state is spelled now `stopsAt` is required of every entry.
		expect(mapStops([], [{ id: 'pending', stopsAt: () => [] }], NONE, project)).toEqual([])
	})

	it('keeps a stop ordinal aligned with the caller when an earlier one drops', () => {
		// A plural mark's dot that the projection cannot place draws nothing, but
		// the dots after it must still report the caller's own index: that ordinal
		// is what a click and the cursor hand back.
		const stops = mapStops(
			[],
			[
				{
					id: 'fleet',
					stopsAt: () => [
						[99, 99],
						[10, 0],
					],
				},
			],
			NONE,
			(at: LngLat) => (at[0] > 50 ? null : { x: at[0], y: at[1] }),
		)

		expect(stops).toHaveLength(1)

		expect(stops[0]?.target).toEqual({ kind: 'entry', id: 'fleet', stop: 1 })
	})

	it('leaves out a mark the legend has toggled off', () => {
		// A hidden overlay unmounts its shapes but keeps its registration, so
		// without this the cursor would stand on a mark that draws nothing, read it
		// out, and pick it. A toggled-off region is different (it still paints, in
		// the neutral fill) so the geography stays whole.
		const stops = mapStops(
			[[0, 0]],
			[
				{ id: 'shown', stopsAt: () => [[5, 5]] },
				{ id: 'off', stopsAt: () => [[8, 8]] },
			],
			new Set(['off']),
			project,
		)

		expect(stops.map((stop) => stop.target)).toEqual([
			{ kind: 'region', index: 0 },
			{ kind: 'entry', id: 'shown', stop: 0 },
		])
	})

	it('reads the stops fresh, so a mark that moves needs no re-registration', () => {
		const stopsAt = vi.fn<() => LngLat[]>(() => [[1, 1]])

		mapStops([], [{ id: 'route', stopsAt }], NONE, project)

		stopsAt.mockReturnValue([[2, 2]])

		expect(mapStops([], [{ id: 'route', stopsAt }], NONE, project)[0]?.at).toEqual({ x: 2, y: 2 })
	})
})

describe('stepNearest', () => {
	it('steps to the nearest stop bearing the arrow, not the next by index', () => {
		expect(stepNearest(ROW, 0, 'east')).toBe(1)

		expect(stepNearest(ROW, 1, 'east')).toBe(2)

		expect(stepNearest(ROW, 2, 'west')).toBe(1)
	})

	it('reads north and south against frame coordinates, where y grows downward', () => {
		expect(stepNearest(COLUMN, 0, 'south')).toBe(1)

		expect(stepNearest(COLUMN, 1, 'north')).toBe(0)

		expect(stepNearest(COLUMN, 0, 'north')).toBeNull()
	})

	it('reports nothing at the edge, so the caller holds the cursor rather than wraps', () => {
		expect(stepNearest(ROW, 2, 'east')).toBeNull()

		expect(stepNearest(ROW, 0, 'west')).toBeNull()

		// A row has no vertical neighbor in either direction.
		expect(stepNearest(ROW, 1, 'north')).toBeNull()
	})

	it('reaches a stop on the diagonal from either of its two wedges', () => {
		// The four wedges tile the plane, so a stop at 45° lies in two of them and
		// both readings are true, which is why no step needs a fallback.
		const diagonal = [region(0, 0, 0), region(1, 10, 10)]

		expect(stepNearest(diagonal, 0, 'east')).toBe(1)

		expect(stepNearest(diagonal, 0, 'south')).toBe(1)

		expect(stepNearest(diagonal, 0, 'west')).toBeNull()
	})

	it('visits each stop of a stack in list order before it leaves the stack', () => {
		// A geofence and the point at its center share one position.
		const stacked = [region(0, 0, 0), entry('zone', 10, 0), entry('depot', 10, 0), region(1, 20, 0)]

		expect(stepNearest(stacked, 0, 'east')).toBe(1)

		// Any arrow steps down the stack first.
		expect(stepNearest(stacked, 1, 'west')).toBe(2)

		expect(stepNearest(stacked, 2, 'east')).toBe(3)

		// A step back into the stack lands on its first stop.
		expect(stepNearest(stacked, 3, 'west')).toBe(1)
	})

	it('crosses between a region and an overlay, which share one field', () => {
		const mixed = [region(0, 0, 0), entry('depot', 10, 0)]

		expect(stepNearest(mixed, 0, 'east')).toBe(1)

		expect(stepNearest(mixed, 1, 'west')).toBe(0)
	})
})

describe('moveCursor', () => {
	it('enters at the first stop on the first arrow rather than stepping past it', () => {
		expect(moveCursor(null, 'ArrowRight', ROW).stop).toBe(ROW[0])

		expect(moveCursor(null, 'ArrowUp', ROW).stop).toBe(ROW[0])
	})

	it('steps by compass direction once the cursor is on the map', () => {
		expect(moveCursor(0, 'ArrowRight', ROW).stop).toBe(ROW[1])

		expect(moveCursor(1, 'ArrowLeft', ROW).stop).toBe(ROW[0])
	})

	it('holds the cursor at the edge instead of wrapping to the far side', () => {
		expect(moveCursor(2, 'ArrowRight', ROW).stop).toBe(ROW[2])

		expect(moveCursor(0, 'ArrowLeft', ROW).stop).toBe(ROW[0])
	})

	it('jumps to the ends of the list with Home and End', () => {
		expect(moveCursor(1, 'Home', ROW).stop).toBe(ROW[0])

		expect(moveCursor(1, 'End', ROW).stop).toBe(ROW[2])
	})

	it('clears on Escape', () => {
		expect(moveCursor(1, 'Escape', ROW)).toEqual({ handled: true, leave: true, stop: null })
	})

	it('leaves an unhandled key alone', () => {
		expect(moveCursor(1, 'a', ROW).handled).toBe(false)
	})

	it('claims a navigation key on a map with no stop, but does not leave', () => {
		// A zoom map earns the stop with nothing to navigate. The key must not
		// scroll the page, and only Escape takes focus off the map.
		for (const key of ['ArrowRight', 'ArrowUp', 'Home', 'End']) {
			expect(moveCursor(null, key, [])).toEqual({ handled: true, leave: false, stop: null })
		}

		expect(moveCursor(null, 'Escape', [])).toEqual({ handled: true, leave: true, stop: null })
	})

	it('re-enters at the first stop when the cursor names one the list has lost', () => {
		// An overlay that unmounts, or a geography swap, shortens the list under a
		// parked cursor.
		expect(moveCursor(9, 'ArrowRight', ROW).stop).toBe(ROW[0])
	})
})
