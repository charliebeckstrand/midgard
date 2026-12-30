// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import {
	bandBoundaries,
	bandIndexAt,
	bandScale,
	nearestBandIndex,
} from '../../modules/chart/engine/chart-scale'
import { FLOAT } from '../helpers/geometry/tolerance'
import { test } from '../helpers/property'

// `chart-scale.test.ts` holds the properties of the ticks, of the linear map,
// and of the band centers. The properties below add the band edges and the two
// hit tests, which read a pointer coordinate back to a band.

/** A band scale over a plot extent in whole pixels, as the charts give it. */
const band = () =>
	fc.record({
		count: fc.integer({ min: 1, max: 24 }),
		from: fc.integer({ min: -200, max: 200 }),
		width: fc.integer({ min: 24, max: 1200 }),
		padding: fc.integer({ min: 0, max: 100 }).map((percent) => percent / 100),
	})

/**
 * A fraction of one slot. The bounds keep a point a hundredth of a slot clear
 * of a slot edge, where the floor of the hit test can round either way.
 */
const inSlot = () => fc.integer({ min: 1, max: 99 }).map((percent) => percent / 100)

describe('bandScale · edge properties', () => {
	test.prop([band()])('holds each band inside its own slot', ({ count, from, width, padding }) => {
		const scale = bandScale({ count, range: [from, from + width], padding })

		for (let index = 0; index < count; index++) {
			const slot = from + index * scale.step

			expect(scale.at(index)).toBeGreaterThanOrEqual(slot - FLOAT)

			expect(scale.at(index) + scale.width).toBeLessThanOrEqual(slot + scale.step + FLOAT)
		}
	})

	test.prop([band()])('fills the range with the slots', ({ count, from, width, padding }) => {
		const scale = bandScale({ count, range: [from, from + width], padding })

		expect(scale.step * count).toBeNear(width, FLOAT)

		expect(scale.width).toBeNear(scale.step * (1 - padding), FLOAT)
	})
})

describe('bandIndexAt · properties', () => {
	test.prop([band(), fc.nat(), inSlot()])(
		'reads a point inside a slot as the index of that slot',
		({ count, from, width, padding }, pick, part) => {
			const scale = bandScale({ count, range: [from, from + width], padding })

			const index = pick % count

			const position = from + (index + part) * scale.step

			expect(bandIndexAt(position, scale, count)).toBe(index)

			expect(nearestBandIndex(position, scale, count)).toBe(index)
		},
	)

	test.prop([band(), fc.integer({ min: 1, max: 500 }), fc.boolean()])(
		'misses past the ends, where the nearest band is the end band',
		({ count, from, width, padding }, beyond, before) => {
			const scale = bandScale({ count, range: [from, from + width], padding })

			const position = before ? from - beyond : from + width + beyond

			expect(bandIndexAt(position, scale, count)).toBeNull()

			expect(nearestBandIndex(position, scale, count)).toBe(before ? 0 : count - 1)
		},
	)
})

describe('bandScale · places', () => {
	const scale = bandScale({ count: 4, range: [0, 400], places: [0, 0.1, 0.1, 1] })

	it('keeps the end centers of the equal slots, and places the rest between them', () => {
		expect([0, 1, 2, 3].map(scale.center)).toEqual([50, 80, 80, 350])
	})

	it('centers each band on its center', () => {
		expect(scale.at(1) + scale.width / 2).toBeNear(scale.center(1), FLOAT)
	})

	it('ends each slot halfway to the next center', () => {
		expect(bandBoundaries(scale, 4)).toEqual([65, 80, 215])
	})

	it('reads a point as the row with the nearest center', () => {
		const rows = [-20, 50, 64, 66, 79, 81, 214, 216, 390].map((x) => nearestBandIndex(x, scale, 4))

		// The end of a slot reads as the next row, as with equal slots.
		expect(nearestBandIndex(65, scale, 4)).toBe(1)

		// The two rows at 80 share the pointer: the first before it, the second after it.
		expect(rows).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3])
	})
})
