// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import { TICK_TARGET } from '../../modules/chart/engine/chart-constants'
import {
	bandBoundaries,
	bandScale,
	linearScale,
	logScale,
	nearestBandIndex,
	thinTicks,
	valueScale,
} from '../../modules/chart/engine/chart-scale'
import { FLOAT } from '../helpers/geometry/tolerance'
import { test } from '../helpers/property'

/**
 * The padded domain of a flat series puts its value within half a frame unit of
 * the middle of the range.
 */
const HALF_FRAME_UNIT = 0.5

describe('linearScale', () => {
	it('derives the domain from the finite values and lands ticks on clean steps', () => {
		const scale = linearScale({ values: [12, 87, 45], range: [100, 0], tickTarget: 4 })

		expect(scale).not.toBeNull()

		expect(scale?.domain[0]).toBeLessThanOrEqual(12)

		expect(scale?.domain[1]).toBeGreaterThanOrEqual(87)

		// 1/2/5 stepping: every tick is a multiple of the derived step.
		expect(scale?.ticks).toContain(20)

		expect(scale?.ticks.at(0)).toBe(scale?.domain[0])

		expect(scale?.ticks.at(-1)).toBe(scale?.domain[1])
	})

	it('steps at the span that a pin leaves visible, not at the data past the pin', () => {
		const ceiling = linearScale({
			values: [0, 40, 1000],
			range: [100, 0],
			tickTarget: TICK_TARGET,
			zeroBaseline: true,
			max: 100,
		})

		expect(ceiling?.ticks).toEqual([0, 50, 100])

		const floor = linearScale({
			values: [-1000, 60],
			range: [100, 0],
			tickTarget: TICK_TARGET,
			min: 0,
			max: 100,
		})

		expect(floor?.ticks).toEqual([0, 50, 100])
	})

	it('steps at the whole span where the pins leave none', () => {
		const scale = linearScale({
			values: [500, 1000],
			range: [100, 0],
			tickTarget: TICK_TARGET,
			max: 100,
		})

		expect(scale?.domain.every(Number.isFinite)).toBe(true)

		expect(scale?.ticks.every(Number.isFinite)).toBe(true)
	})

	it('keeps the domain of a large box where a short box aims for fewer ticks', () => {
		const options = { values: [42, 71], range: [96, 0] as [number, number], zeroBaseline: true }

		const large = linearScale({ ...options, tickTarget: 4 })

		const short = linearScale({ ...options, tickTarget: 3 })

		expect(large?.domain).toEqual([0, 80])

		expect(short?.domain).toEqual([0, 80])

		expect(short?.ticks).toEqual([0, 40, 80])
	})

	it('maps the domain onto the range with out-of-domain values clamped', () => {
		const scale = linearScale({
			values: [0, 100],
			range: [200, 0],
			tickTarget: 4,
			min: 0,
			max: 100,
		})

		expect(scale?.map(0)).toBe(200)

		expect(scale?.map(100)).toBe(0)

		expect(scale?.map(50)).toBe(100)

		expect(scale?.map(-10)).toBe(200)

		expect(scale?.map(250)).toBe(0)
	})

	it('anchors the domain at zero for the bar baseline', () => {
		const positive = linearScale({
			values: [40, 90],
			range: [100, 0],
			tickTarget: 4,
			zeroBaseline: true,
		})

		expect(positive?.domain[0]).toBe(0)

		const negative = linearScale({
			values: [-30, 60],
			range: [100, 0],
			tickTarget: 4,
			zeroBaseline: true,
		})

		expect(negative?.domain[0]).toBeLessThanOrEqual(-30)

		expect(negative?.domain[1]).toBeGreaterThanOrEqual(60)

		expect(negative?.ticks).toContain(0)
	})

	it('reserves label headroom past an unpinned extreme, solving for the grown span', () => {
		// Pin the floor so only the ceiling widens. The peak (97) otherwise sits
		// 3px below the nice ceiling of 100: too little for a ~21px label. The
		// widened ceiling must leave a full 21px once the larger span is accounted
		// for; a naive px→value pass would fall short.
		const base = linearScale({ values: [3, 97], range: [100, 0], tickTarget: 4, min: 0 })

		expect(base?.domain[1]).toBe(100)

		const roomy = linearScale({
			values: [3, 97],
			range: [100, 0],
			tickTarget: 4,
			min: 0,
			headroom: { ceiling: 21, floor: 21 },
		})

		const [low, high] = roomy?.domain ?? [0, 0]

		// The pinned floor holds; the ceiling widened so the peak clears it by ~21px.
		expect(low).toBe(0)

		const clearancePx = (high - 97) / ((high - low) / 100)

		expect(clearancePx).toBeGreaterThanOrEqual(20.5)

		expect(clearancePx).toBeLessThan(22)
	})

	it('shares one span so both extremes clear their edges when both widen', () => {
		// Neither pinned: the peak needs room above, the trough below. Both clear
		// their edge by ~10px, and the data still spans the middle.
		const scale = linearScale({
			values: [20, 80],
			range: [100, 0],
			tickTarget: 4,
			headroom: { ceiling: 10, floor: 10 },
		})

		const [low, high] = scale?.domain ?? [0, 0]

		const perPx = (high - low) / 100

		expect((high - 80) / perPx).toBeGreaterThanOrEqual(9.5)

		expect((20 - low) / perPx).toBeGreaterThanOrEqual(9.5)
	})

	it('keeps the label room past each extreme at every affordable height', () => {
		// The peak's label centers above the point, 25px (offset, height, and the
		// edge gap) past it. The trough's label can sit level beside the point,
		// 17px (height and edge gap) past it. The room reserved for each must clear its threshold with slack
		// at EVERY size a label can render at: a room that only met it would leave
		// the label on that threshold, and a live resize would move it from spot
		// to spot. Sweep the plot heights a resize passes through: past the
		// affordability cutoff each gap holds strictly past its threshold.
		const values = [12, -6, 9, -14, 18, 7]

		const headroom = { ceiling: 26, floor: 18 }

		for (let rangePx = 104; rangePx <= 400; rangePx += 1) {
			const scale = linearScale({ values, range: [rangePx, 0], tickTarget: 4, headroom })

			if (!scale) throw new Error('scale must resolve')

			const perPx = (scale.domain[1] - scale.domain[0]) / rangePx

			expect((scale.domain[1] - 18) / perPx).toBeGreaterThan(25)

			expect((-14 - scale.domain[0]) / perPx).toBeGreaterThan(17)

			// The floor is always a tick.
			expect(scale.ticks[0]).toBe(scale.domain[0])
		}
	})

	it('reserves a quarter of the range on a side whose room is past a quarter', () => {
		const values = [12, -6, 9, -14, 18, 7]

		const scale = linearScale({
			values,
			range: [100, 0],
			tickTarget: 4,
			headroom: { ceiling: 26, floor: 18 },
		})

		const [low, high] = scale?.domain ?? [0, 0]

		// The ceiling room (26 of 100px) is past the cap, so the peak clears the
		// ceiling by the cap; the floor room (18) is not.
		expect((high - 18) / (high - low)).toBeNear(0.25, FLOAT)
	})

	it('never takes back a widened bound as the plot shrinks', () => {
		// The step search of the prepaint finds no decision that changes and
		// changes back in a few px. As the plot shrinks, the share of a room grows
		// to the cap and stays there, so the floor only steps down and the ceiling
		// only rises. At a room past the cap, a bound that came back to its nice
		// value moved the marks two times in a few px of a resize.
		for (const values of [
			[380, 900, 520],
			[12, -6, 9, -14, 18, 7],
		]) {
			let previous: readonly [number, number] | undefined

			for (let rangePx = 400; rangePx >= 24; rangePx--) {
				const scale = linearScale({
					values,
					range: [rangePx, 0],
					tickTarget: 4,
					headroom: { ceiling: 26, floor: 18 },
				})

				if (!scale) throw new Error('scale must resolve')

				if (previous) {
					expect(scale.domain[0]).toBeLessThanOrEqual(previous[0])

					expect(scale.domain[1]).toBeGreaterThanOrEqual(previous[1] - FLOAT)
				}

				previous = scale.domain
			}
		}
	})

	it.each([
		{ values: [0, 40, 100, 60], integer: false },
		{ values: [0, 3, 5, 2], integer: true },
		{ values: [2, 40, 100, 60], integer: false },
	])(
		'never steps the floor under zero for data at or above zero ($values)',
		({ values, integer }) => {
			// The trough sits on, or just over, a zero floor, so it has no room for a
			// label under it. A step under zero would print a negative tick on a count
			// or a revenue axis. The floor holds at zero, and the trough label drops.
			const scale = linearScale({
				values,
				range: [250, 0],
				tickTarget: 4,
				integer,
				headroom: { ceiling: 26, floor: 18 },
			})

			expect(scale?.domain[0]).toBe(0)

			expect(scale?.ticks.every((tick) => tick >= 0)).toBe(true)
		},
	)

	it('keeps the nice floor when the trough already clears it by the floor room', () => {
		// The trough (-14) sits 6 units over the nice floor (-20): past the 18px
		// floor room at this height. The floor stays, so the axis rule is the -20
		// gridline. The ceiling still widens for the centered peak label.
		const scale = linearScale({
			values: [12, -6, 9, -14, 18, 7],
			range: [200, 0],
			tickTarget: 4,
			headroom: { ceiling: 26, floor: 18 },
		})

		expect(scale?.domain[0]).toBe(-20)

		expect(scale?.domain[1]).toBeGreaterThan(20)
	})

	it('caps the reserved gaps so the data keeps at least half the plot', () => {
		// At an affordable height each reserved gap takes at most a quarter of the
		// range. The ceiling gap is exact. The floor rounds down past its gap to
		// the next tick, which can add one step, but no more: one step higher, the
		// trough would not clear the floor.
		const scale = linearScale({
			values: [20, 80],
			range: [100, 0],
			tickTarget: 4,
			headroom: { ceiling: 25, floor: 25 },
		})

		const [low, high] = scale?.domain ?? [0, 0]

		const step = 20

		expect((high - 80) / (high - low)).toBeLessThanOrEqual(0.25 + FLOAT)

		expect((80 - 20) / (high - low - step)).toBeGreaterThanOrEqual(0.5)
	})

	it('drops a widened floor to the next tick, so the floor rule and its gridline are one line', () => {
		// The trough (-14) needs room for its label under it, past the nice floor
		// (-20). The floor drops to the tick at -30, not to a value between ticks
		// a few px under the -20 gridline. The ceiling has no rule, so it widens
		// exactly and carries no tick.
		const scale = linearScale({
			values: [12, -6, 9, -14, 18, 7],
			range: [150, 0],
			tickTarget: 4,
			headroom: { ceiling: 25, floor: 25 },
		})

		expect(scale?.domain[0]).toBe(-30)

		expect(scale?.ticks[0]).toBe(-30)

		expect(scale?.map(-30)).toBe(150)

		expect(scale?.ticks.at(-1)).toBeLessThan(scale?.domain[1] ?? 0)
	})

	it('never widens a pinned bound for headroom', () => {
		const scale = linearScale({
			values: [3, 97],
			range: [100, 0],
			tickTarget: 4,
			max: 97,
			headroom: { ceiling: 21, floor: 21 },
		})

		// The pin holds exactly despite the headroom ask; the unpinned floor is free.
		expect(scale?.domain[1]).toBe(97)
	})

	it('keeps a pinned bound exact instead of rounding it to a tick', () => {
		const scale = linearScale({
			values: [3, 97],
			range: [100, 0],
			tickTarget: 4,
			min: 3,
			max: 97,
		})

		expect(scale?.domain).toEqual([3, 97])

		// Ticks stay inside the pinned domain.
		expect(scale?.ticks.every((tick) => tick >= 3 && tick <= 97)).toBe(true)
	})

	it('fits the domain tight to the data at the spark tier, drawing no ticks', () => {
		// A spark scale carries no axis (`tickTarget` 0), so it fits the domain to the
		// data extent rather than nice-stepping [3, 47] out to [0, 50]: the sparkline
		// spans its box top to bottom instead of sinking into a band of air.
		const scale = linearScale({ values: [3, 47], range: [100, 0], tickTarget: 0 })

		expect(scale?.domain).toEqual([3, 47])

		expect(scale?.ticks).toEqual([])

		// The extremes land on the range edges, so the marks fill the full height.
		expect(scale?.map(3)).toBe(100)

		expect(scale?.map(47)).toBe(0)

		// A pin still wins on its own side; the other bound stays tight.
		const pinned = linearScale({ values: [3, 47], range: [100, 0], tickTarget: 0, min: 0 })

		expect(pinned?.domain).toEqual([0, 47])
	})

	it('steps the ticks of an integer axis by whole numbers', () => {
		const counts = { values: [0, 1, 2], range: [100, 0] as [number, number], tickTarget: 4 }

		expect(linearScale(counts)?.ticks).toEqual([0, 0.5, 1, 1.5, 2])

		expect(linearScale({ ...counts, integer: true })?.ticks).toEqual([0, 1, 2])

		// A clean step past 1 is already whole, so the option leaves it.
		expect(linearScale({ ...counts, values: [0, 40], integer: true })?.ticks).toEqual([
			0, 10, 20, 30, 40,
		])
	})

	it('ignores non-finite values without collapsing the scale', () => {
		const scale = linearScale({
			values: [10, Number.NaN, 30, Number.POSITIVE_INFINITY],
			range: [100, 0],
			tickTarget: 4,
		})

		expect(scale?.domain[0]).toBeLessThanOrEqual(10)

		expect(scale?.domain[1]).toBeGreaterThanOrEqual(30)
	})

	it('drops a non-finite pin rather than pin the domain to it', () => {
		// A pin read from an empty input (`parseFloat('')`) is NaN. Honored, it
		// pins the domain to NaN and every mark maps to NaN.
		const scale = linearScale({
			values: [10, 50],
			range: [100, 0],
			tickTarget: 4,
			min: Number.NaN,
			max: Number.POSITIVE_INFINITY,
		})

		const bare = linearScale({ values: [10, 50], range: [100, 0], tickTarget: 4 })

		expect(scale?.domain).toEqual(bare?.domain)

		expect(Number.isFinite(scale?.map(30))).toBe(true)
	})

	it('returns null when nothing yields a domain', () => {
		expect(linearScale({ values: [], range: [100, 0], tickTarget: 4 })).toBeNull()

		expect(linearScale({ values: [Number.NaN], range: [100, 0], tickTarget: 4 })).toBeNull()
	})

	it('yields no domain from the zero baseline alone', () => {
		// Zero is an anchor, not a value. With nothing to plot, an empty bar chart
		// drew a 0 to 1 grid while an empty line chart drew none.
		const empty = { range: [100, 0] as [number, number], tickTarget: 4, zeroBaseline: true }

		expect(linearScale({ ...empty, values: [] })).toBeNull()

		expect(linearScale({ ...empty, values: [Number.NaN] })).toBeNull()

		// A pin yields a domain, and the baseline joins it.
		expect(linearScale({ ...empty, values: [], max: 50 })?.domain).toEqual([0, 50])
	})

	it('widens a flat series so the value still renders mid-domain', () => {
		const scale = linearScale({ values: [7, 7, 7], range: [100, 0], tickTarget: 4 })

		expect(scale?.domain[0]).toBeLessThan(7)

		expect(scale?.domain[1]).toBeGreaterThan(7)

		const zeros = linearScale({
			values: [0, 0],
			range: [100, 0],
			tickTarget: 4,
			zeroBaseline: true,
		})

		expect(zeros?.domain).toEqual([0, 1])
	})

	it('gives a flat series air in proportion to its value', () => {
		// A constant 0.05 took a unit of air each side and read over [-1, 1.5],
		// the line pressed flat near zero.
		const small = linearScale({ values: [0.05, 0.05], range: [100, 0], tickTarget: 4 })

		expect(small?.domain[0]).toBeGreaterThanOrEqual(0)

		expect(small?.domain[1]).toBeLessThanOrEqual(0.1)

		expect(small?.map(0.05)).toBeNear(50, HALF_FRAME_UNIT)

		const negative = linearScale({ values: [-40, -40], range: [100, 0], tickTarget: 4 })

		expect(negative?.domain[0]).toBeGreaterThanOrEqual(-80)

		expect(negative?.domain[1]).toBeLessThanOrEqual(0)

		// A flat zero with no zero baseline keeps a unit of air.
		expect(linearScale({ values: [0, 0], range: [100, 0], tickTarget: 4 })?.domain).toEqual([-1, 1])
	})
})

/** The native `Array.prototype.push`, which {@link bounded} restores. */
const nativePush = Array.prototype.push

/**
 * Runs `run` with a limit on the calls to `Array.prototype.push`. A tick loop
 * that does not stop then throws, and the worker does not hang.
 */
function bounded<T>(run: () => T, limit = 100_000): T {
	let calls = 0

	Array.prototype.push = function (this: unknown[], ...items: unknown[]) {
		calls += 1

		if (calls > limit) throw new Error(`the tick loop ran past ${limit} pushes`)

		return nativePush.apply(this, items)
	}

	try {
		return run()
	} finally {
		Array.prototype.push = nativePush
	}
}

describe('linearScale · float noise and large magnitudes', () => {
	it('stops on values that differ only by float noise (0.3 and 0.1 + 0.2)', () => {
		const scale = bounded(() =>
			linearScale({ values: [0.3, 0.1 + 0.2], range: [200, 0], tickTarget: 5 }),
		)

		expect(scale?.ticks.length).toBeLessThan(20)
	})

	it('stops on a near-flat series at a large magnitude', () => {
		const scale = bounded(() =>
			linearScale({ values: [1e17, 1e17 + 16], range: [200, 0], tickTarget: 5 }),
		)

		expect(scale?.ticks.length).toBeLessThan(20)
	})

	it('gives a flat series at a large magnitude a finite domain', () => {
		const scale = bounded(() =>
			linearScale({ values: [1e17, 1e17], range: [200, 0], tickTarget: 5 }),
		)

		expect(Number.isFinite(scale?.domain[0])).toBe(true)

		expect(Number.isFinite(scale?.map(1e17))).toBe(true)
	})

	it('keeps the zero floor when headroom widens a zero-baseline scale', () => {
		// AreaChart and ComboChart add headroom for the value labels to a zero-baseline scale.
		const scale = linearScale({
			values: [10, 50],
			range: [200, 0],
			tickTarget: 5,
			zeroBaseline: true,
			headroom: { ceiling: 20, floor: 20 },
		})

		expect(scale?.domain[0]).toBe(0)
	})

	it('puts decimal ticks on exact multiples of the step, with no float drift', () => {
		const scale = linearScale({ values: [0, 0.7], range: [200, 0], tickTarget: 7 })

		// A caller format such as `${value}%` prints the raw tick.
		expect(scale?.ticks.map(String)).toEqual(['0', '0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7'])
	})
})

describe('bandScale', () => {
	it('splits the range into equal slots with centered bands', () => {
		const scale = bandScale({ count: 4, range: [0, 400], padding: 0.2 })

		expect(scale.step).toBe(100)

		expect(scale.width).toBe(80)

		expect(scale.at(0)).toBe(10)

		expect(scale.center(0)).toBe(50)

		expect(scale.center(3)).toBe(350)
	})

	it('yields zero-width bands rather than NaNs for an empty count', () => {
		const scale = bandScale({ count: 0, range: [0, 400] })

		expect(scale.step).toBe(0)

		expect(scale.width).toBe(0)
	})
})

describe('bandBoundaries', () => {
	it('rules one line per gap, halfway between adjacent centers, none at the ends', () => {
		const scale = bandScale({ count: 4, range: [0, 400] })

		// Centers land at 50, 150, 250, 350; boundaries at their midpoints.
		expect(bandBoundaries(scale, 4)).toEqual([100, 200, 300])
	})

	it('draws nothing below two bands or on a collapsed scale', () => {
		expect(bandBoundaries(bandScale({ count: 1, range: [0, 400] }), 1)).toEqual([])

		expect(bandBoundaries(bandScale({ count: 0, range: [0, 400] }), 0)).toEqual([])
	})
})

describe('nearestBandIndex', () => {
	const scale = bandScale({ count: 4, range: [0, 400] })

	it('resolves a pointer x to the band under it', () => {
		expect(nearestBandIndex(50, scale, 4)).toBe(0)

		expect(nearestBandIndex(150, scale, 4)).toBe(1)

		expect(nearestBandIndex(399, scale, 4)).toBe(3)
	})

	it('clamps outside the range and refuses an empty scale', () => {
		expect(nearestBandIndex(-20, scale, 4)).toBe(0)

		expect(nearestBandIndex(500, scale, 4)).toBe(3)

		expect(nearestBandIndex(50, bandScale({ count: 0, range: [0, 400] }), 0)).toBeNull()
	})
})

// The tables above hold the documented examples. The properties below read the
// same scales over a generated domain, so a tick that lands off its step
// shrinks to the smallest series that shows it.
//
// The generators stay on realistic chart numbers: integers, and thousandths of
// one. A pair of subnormal doubles gives a span whose nice step underflows to
// zero, which is a shape no chart reaches and no tick loop ends on.
const value = () =>
	fc.oneof(
		fc.integer({ min: -10_000, max: 10_000 }),
		fc.integer({ min: -1_000_000, max: 1_000_000 }).map((raw) => raw / 1000),
	)

const values = () => fc.array(value(), { minLength: 1, maxLength: 8 })

/** A plot extent in pixels, written top-to-bottom as the charts write it. */
const range = () =>
	fc
		.tuple(fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 400 }))
		.filter(([from, to]) => from !== to)

/** A tick target that asks for an axis, so the spark tier stays out of these. */
const tickTarget = () => fc.integer({ min: 1, max: 12 })

/**
 * The mantissa of `step`, in `[1, 10)`. A clean step is a mantissa of 1, 2, or
 * 5 over a power of ten, and the scaling loop reads that power off without
 * `Math.log10`, whose result at a power of ten is not always exact.
 */
function mantissa(step: number): number {
	let scaled = step

	while (scaled >= 9.999_999_9) scaled /= 10

	while (scaled < 0.999_999_9) scaled *= 10

	return scaled
}

/** The relative noise of a scale calculation: one part in a million of the step or the domain. */
const RELATIVE_FLOAT = 1e-6

describe('linearScale · tick properties', () => {
	test.prop([values(), range(), tickTarget()])(
		'spaces every tick by one step',
		(series, extent, target) => {
			const scale = linearScale({ values: series, range: extent, tickTarget: target })

			if (!scale) throw new Error('a finite series must resolve')

			expect(scale.ticks.length).toBeGreaterThanOrEqual(1)

			if (scale.ticks.length < 2) return

			const step = (scale.ticks[1] as number) - (scale.ticks[0] as number)

			expect(step).toBeGreaterThan(0)

			for (let index = 1; index < scale.ticks.length; index++) {
				const gap = (scale.ticks[index] as number) - (scale.ticks[index - 1] as number)

				expect(gap).toBeNear(step, Math.abs(step) * RELATIVE_FLOAT)
			}
		},
	)

	test.prop([values(), range(), tickTarget()])(
		'steps by one, two, or five over a power of ten at the full tick target',
		(series, extent, target) => {
			const scale = linearScale({
				values: series,
				range: extent,
				tickTarget: Math.max(target, TICK_TARGET),
			})

			if (!scale || scale.ticks.length < 2) return

			const step = (scale.ticks[1] as number) - (scale.ticks[0] as number)

			const unit = mantissa(step)

			expect(Number(unit.toPrecision(6))).toBeOneOf([1, 2, 5])
		},
	)

	test.prop([values(), range(), tickTarget(), fc.boolean()])(
		'keeps the domain of the full tick target, and draws a subset of its ticks with its zero',
		(series, extent, target, zeroBaseline) => {
			const options = { values: series, range: extent, zeroBaseline }

			const scale = linearScale({ ...options, tickTarget: target })

			const full = linearScale({ ...options, tickTarget: Math.max(target, TICK_TARGET) })

			if (!scale || !full) throw new Error('a finite series must resolve')

			expect(scale.domain).toEqual(full.domain)

			for (const tick of scale.ticks) expect(full.ticks).toContain(tick)

			if (full.ticks.includes(0)) expect(scale.ticks).toContain(0)
		},
	)

	test.prop([values(), range(), tickTarget()])(
		'keeps every tick inside the domain',
		(series, extent, target) => {
			const scale = linearScale({ values: series, range: extent, tickTarget: target })

			if (!scale) throw new Error('a finite series must resolve')

			const [low, high] = scale.domain

			const slack = (high - low) * RELATIVE_FLOAT

			for (const tick of scale.ticks) {
				expect(tick).toBeGreaterThanOrEqual(low - slack)

				expect(tick).toBeLessThanOrEqual(high + slack)
			}
		},
	)

	test.prop([values(), range(), tickTarget()])(
		'holds the whole series inside an unpinned domain',
		(series, extent, target) => {
			const scale = linearScale({ values: series, range: extent, tickTarget: target })

			if (!scale) throw new Error('a finite series must resolve')

			const [low, high] = scale.domain

			const slack = (high - low) * FLOAT

			for (const datum of series) {
				expect(datum).toBeGreaterThanOrEqual(low - slack)

				expect(datum).toBeLessThanOrEqual(high + slack)
			}
		},
	)

	test.prop([values(), range()])('draws no tick at the spark tier', (series, extent) => {
		const scale = linearScale({ values: series, range: extent, tickTarget: 0 })

		expect(scale?.ticks).toEqual([])
	})
})

describe('linearScale · map properties', () => {
	test.prop([values(), range(), tickTarget()])(
		'sends each domain edge to its own range edge',
		(series, extent, target) => {
			const scale = linearScale({ values: series, range: extent, tickTarget: target })

			if (!scale) throw new Error('a finite series must resolve')

			expect(scale.map(scale.domain[0])).toBe(extent[0])

			expect(scale.map(scale.domain[1])).toBe(extent[1])
		},
	)

	test.prop([values(), range(), tickTarget(), value(), value()])(
		'never reverses the order of two values',
		(series, extent, target, a, b) => {
			const scale = linearScale({ values: series, range: extent, tickTarget: target })

			if (!scale) throw new Error('a finite series must resolve')

			const [low, high] = a <= b ? [a, b] : [b, a]

			const travel = (scale.map(high) - scale.map(low)) * (extent[1] - extent[0])

			expect(travel).toBeGreaterThanOrEqual(0)
		},
	)

	test.prop([values(), range(), tickTarget(), fc.integer({ min: 1, max: 5000 })])(
		'clamps a value outside the domain to that edge',
		(series, extent, target, beyond) => {
			const scale = linearScale({ values: series, range: extent, tickTarget: target })

			if (!scale) throw new Error('a finite series must resolve')

			expect(scale.map(scale.domain[0] - beyond)).toBe(scale.map(scale.domain[0]))

			expect(scale.map(scale.domain[1] + beyond)).toBe(scale.map(scale.domain[1]))
		},
	)
})

describe('bandScale · properties', () => {
	const band = () =>
		fc.record({
			count: fc.integer({ min: 1, max: 24 }),
			width: fc.integer({ min: 24, max: 1200 }),
			padding: fc.integer({ min: 0, max: 90 }).map((percent) => percent / 100),
		})

	test.prop([band()])('reads a band center back as its own index', ({ count, width, padding }) => {
		const scale = bandScale({ count, range: [0, width], padding })

		for (let index = 0; index < count; index++) {
			expect(nearestBandIndex(scale.center(index), scale, count)).toBe(index)
		}
	})

	test.prop([band()])('centers each band in its slot', ({ count, width, padding }) => {
		const scale = bandScale({ count, range: [0, width], padding })

		for (let index = 0; index < count; index++) {
			expect(scale.center(index) - scale.at(index)).toBeNear(
				scale.width / 2,
				Math.abs(scale.step) * RELATIVE_FLOAT,
			)
		}
	})

	test.prop([band()])('rules one boundary per gap, midway', ({ count, width, padding }) => {
		const scale = bandScale({ count, range: [0, width], padding })

		const boundaries = bandBoundaries(scale, count)

		expect(boundaries).toHaveLength(Math.max(0, count - 1))

		boundaries.forEach((boundary, index) => {
			const midpoint = (scale.center(index) + scale.center(index + 1)) / 2

			expect(boundary).toBeNear(midpoint, Math.abs(scale.step) * RELATIVE_FLOAT)
		})
	})
})

describe('logScale', () => {
	const range: [number, number] = [100, 0]

	it('fits a spark scale to the data, with no tick', () => {
		const scale = logScale({ values: [3, 70, 450], range: [40, 0], tickTarget: 0 })

		expect(scale?.domain[0]).toBeNear(3, FLOAT)

		expect(scale?.domain[1]).toBeNear(450, FLOAT)

		expect(scale?.ticks).toEqual([])
	})

	it('rounds out to whole powers of ten and ticks on each', () => {
		const scale = logScale({ values: [3, 4500], range, tickTarget: 5 })

		expect(scale?.domain).toEqual([1, 10_000])

		expect(scale?.ticks).toEqual([1, 10, 100, 1000, 10_000])

		// Equal ratios take equal room: each decade is a quarter of the range.
		expect(scale?.map(10)).toBeNear(75, FLOAT)

		expect(scale?.map(1000)).toBeNear(25, FLOAT)
	})

	it('ticks every few decades when the decades crowd the axis', () => {
		const scale = logScale({ values: [0.001, 1e9], range, tickTarget: 4 })

		const ticks = scale?.ticks ?? []

		expect(ticks.length).toBeLessThanOrEqual(7)

		const steps = ticks.slice(1).map((tick, index) => Math.log10(tick / (ticks[index] ?? 1)))

		// One step for the whole axis, and more than one decade.
		expect(new Set(steps.map((step) => Math.round(step))).size).toBe(1)

		expect(Math.round(steps[0] ?? 0)).toBeGreaterThan(1)
	})

	it('writes each fractional decade exactly', () => {
		expect(logScale({ values: [0.002, 0.5], range, tickTarget: 5 })?.ticks).toEqual([
			0.001, 0.01, 0.1, 1,
		])
	})

	it('leaves zero and negative values out of the domain, and maps them to the floor', () => {
		const scale = logScale({ values: [-40, 0, 20, 300], range, tickTarget: 5 })

		expect(scale?.domain).toEqual([10, 1000])

		expect(scale?.map(0)).toBe(100)

		expect(scale?.map(-40)).toBe(100)
	})

	it('returns null when no value is above zero', () => {
		expect(logScale({ values: [0, -3], range, tickTarget: 5 })).toBeNull()
	})

	it('ignores a pin at or below zero, and keeps a positive pin exact', () => {
		expect(logScale({ values: [3, 4500], range, tickTarget: 5, min: 0 })?.domain).toEqual([
			1, 10_000,
		])

		expect(
			logScale({ values: [3, 4500], range, tickTarget: 5, min: 2, max: 7000 })?.domain,
		).toEqual([2, 7000])
	})

	it.each([
		[5, [1, 10]],
		[100, [10, 1000]],
		[0.3, [0.1, 1]],
	])('opens the decade that holds a flat series of %s', (value, domain) => {
		expect(logScale({ values: [value, value], range, tickTarget: 5 })?.domain).toEqual(domain)
	})

	it('drops the ticks under 1 on an integer axis, and keeps the domain', () => {
		const scale = logScale({ values: [0.02, 50], range, tickTarget: 5, integer: true })

		expect(scale?.domain).toEqual([0.01, 100])

		expect(scale?.ticks).toEqual([1, 10, 100])
	})
})

describe('valueScale', () => {
	it('builds a log scale for a log axis and ignores the zero baseline there', () => {
		const options = { values: [3, 4500], range: [100, 0] as [number, number], tickTarget: 5 }

		expect(valueScale('log', { ...options, zeroBaseline: true })?.domain).toEqual([1, 10_000])

		expect(valueScale('linear', { ...options, zeroBaseline: true })?.domain[0]).toBe(0)

		const linear = linearScale(options)

		expect(valueScale(undefined, options)).toMatchObject({
			domain: linear?.domain,
			ticks: linear?.ticks,
		})
	})
})

describe('thinTicks', () => {
	it('keeps every nth tick from zero, so the axis keeps its zero label', () => {
		expect(thinTicks([0, 20, 40, 60, 80], 3)).toEqual([0, 40, 80])

		expect(thinTicks([0, 20, 40, 60, 80, 100], 3)).toEqual([0, 40, 80])

		expect(thinTicks([-20, 0, 20, 40, 60], 2)).toEqual([0, 40])

		expect(thinTicks([-40, -20, 0, 20, 40, 60], 3)).toEqual([-40, 0, 40])
	})

	it('counts from the first multiple of the new step where the ticks do not hold zero', () => {
		expect(thinTicks([20, 40, 60, 80, 100], 3)).toEqual([40, 80])

		expect(thinTicks([-30, -20, -10, 0, 10, 20, 30], 2)).toEqual([-20, 0, 20])

		expect(thinTicks([1, 2, 3, 4, 5], 2)).toEqual([2, 4])
	})

	it('counts from the first tick where no tick is a multiple of the new step', () => {
		expect(thinTicks([0.5, 1.5, 2.5, 3.5, 4.5], 2)).toEqual([0.5, 2.5, 4.5])
	})

	it('keeps each tick at the full tick target, or where the ticks already fit', () => {
		expect(thinTicks([0, 20, 40, 60, 80, 100], TICK_TARGET)).toEqual([0, 20, 40, 60, 80, 100])

		expect(thinTicks([0, 50, 100], 2)).toEqual([0, 50, 100])

		expect(thinTicks([0, 50, 100], 0)).toEqual([0, 50, 100])
	})
})

describe('logScale · fewer ticks', () => {
	it('thins the decades after it drops the decades under one', () => {
		// Most decades of the domain are under one. A thinning before the filter
		// keeps -4, -2 and 0, and the filter then leaves only one decade.
		const scale = logScale({ values: [0.0001, 10], range: [96, 0], tickTarget: 2, integer: true })

		expect(scale?.ticks.length).toBeGreaterThanOrEqual(2)

		expect(scale?.ticks.at(0)).toBe(1)
	})
})
