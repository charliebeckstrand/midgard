// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	BAR_LABEL_INSET,
	LABEL_GAP,
	TICK_CHAR_WIDTH,
} from '../../modules/chart/engine/chart-constants'
import type { BarMark } from '../../modules/chart/engine/chart-geometry/bar'
import {
	barMarks,
	barTrackMarks,
	barValueHeadroom,
	barValueLabels,
	stackedBarMarks,
	stackedBarSnaps,
	valueLabelBoxes,
} from '../../modules/chart/engine/chart-geometry/bar'
import { bandScale } from '../../modules/chart/engine/chart-scale'
import { FLOAT } from '../helpers/geometry/tolerance'

describe('barMarks', () => {
	const band = bandScale({ count: 2, range: [0, 200] })

	const map = (value: number) => 100 - value

	it('keeps the bars of a dense group in their own band, in series order', () => {
		const dense = bandScale({ count: 60, range: [0, 300] })

		const marks = barMarks(
			Array.from({ length: 6 }, () => Array.from({ length: 60 }, () => 40)),
			dense,
			map,
			100,
		)

		for (let index = 0; index < 60; index++) {
			const starts = marks.map((series) => series[index]?.x ?? Number.NaN)

			expect(starts).toEqual(starts.toSorted((a, b) => a - b))

			expect(starts[0]).toBeGreaterThanOrEqual(dense.at(index) - FLOAT)

			expect(marks.at(-1)?.[index]?.x1).toBeLessThanOrEqual(dense.at(index) + dense.width + FLOAT)
		}
	})

	it('rounds only the data end and squares the baseline', () => {
		const [row] = barMarks([[40, -20]], band, map, 100)

		const up = row?.[0]

		expect(up?.positive).toBe(true)

		// Starts and ends on the baseline, arcs at the value end.
		expect(up?.d.startsWith('M ')).toBe(true)

		expect(up?.d).toContain('A 4 4 0 0 1')

		expect(up?.d.endsWith('Z')).toBe(true)

		const down = row?.[1]

		expect(down?.positive).toBe(false)

		expect(down?.d).toContain('A 4 4 0 0 0')
	})

	it('transposes the span and the hit rect when horizontal', () => {
		// map(v) = 100 - v, baseline 100: a positive value lands left of the baseline
		// on x, so the bar grows toward smaller x. One band of width 200 → thickness
		// runs down y.
		const [row] = barMarks([[40]], bandScale({ count: 1, range: [0, 40] }), map, 100, 'horizontal')

		const mark = row?.[0]

		// The value span is horizontal (x), the thickness vertical (top/bottom = the band slot).
		expect(mark?.x).toBe(60)

		expect(mark?.x1).toBe(100)

		expect(mark?.top).toBeLessThan(mark?.bottom ?? 0)

		// 40 maps to x=60, right of the baseline's screen x (100), so it is not positive here.
		expect(mark?.positive).toBe(false)

		expect(mark?.d.startsWith('M ')).toBe(true)

		expect(mark?.d.endsWith('Z')).toBe(true)
	})

	it('clamps the radius on short bars instead of inverting', () => {
		const [row] = barMarks([[2]], bandScale({ count: 1, range: [0, 100] }), map, 100)

		expect(row?.[0]?.d).toContain('A 2 2')
	})

	it('omits null and zero values', () => {
		const [row] = barMarks([[null, 0, 10]], bandScale({ count: 3, range: [0, 300] }), map, 100)

		expect(row?.[0]).toBeNull()

		expect(row?.[1]).toBeNull()

		expect(row?.[2]).not.toBeNull()
	})

	it('caps at the spec thickness by default and fills the band under thick', () => {
		// A band wide enough (160) that the default bar caps at the 24px spec.
		const wide = bandScale({ count: 1, range: [0, 200] })

		const [capped] = barMarks([[40]], wide, map, 100)

		const [full] = barMarks([[40]], wide, map, 100, 'vertical', true)

		expect((capped?.[0]?.x1 ?? 0) - (capped?.[0]?.x ?? 0)).toBe(24)

		expect((full?.[0]?.x1 ?? 0) - (full?.[0]?.x ?? 0)).toBe(wide.width)
	})
})

describe('barTrackMarks', () => {
	const band = bandScale({ count: 2, range: [0, 200] })

	it('spans the value extent over each bar slot', () => {
		const [bar] = barMarks([[40, null]], band, (value) => 100 - value, 100)[0] ?? []

		const tracks = barTrackMarks(1, 2, band, [100, 10])

		// One track for each category, a gap included.
		expect(tracks).toHaveLength(2)

		// The first track has the band span of its bar, from the top of the extent to its floor.
		expect(tracks[0]).toEqual({
			d: `M ${bar?.x} 10 H ${bar?.x1} V 100 H ${bar?.x} Z`,
			x: bar?.x,
			x1: bar?.x1,
			top: 10,
			bottom: 100,
		})
	})

	it('takes one track for each series of a group', () => {
		expect(barTrackMarks(3, 2, band, [100, 10])).toHaveLength(6)
	})

	it('transposes when horizontal', () => {
		const [track] = barTrackMarks(
			1,
			1,
			bandScale({ count: 1, range: [10, 100] }),
			[12, 188],
			'horizontal',
		)

		// The value axis runs across: x from one end of the extent to the other.
		expect(track?.d).toMatch(/^M 12 \S+ V \S+ H 188 V \S+ Z$/)

		expect([track?.x, track?.x1]).toEqual([12, 188])
	})
})

describe('barValueLabels', () => {
	const band = bandScale({ count: 2, range: [0, 200] })

	const map = (value: number) => 100 - value

	// The frame runs from 0 to 200 across and from 0 to 200 along.
	const frame = { x: 0, y: 0, width: 200, height: 200 }

	it('centers each label on its bar by default', () => {
		const marks = barMarks([[60, -40]], band, map, 100, 'vertical', true)

		const { placement, labels } = barValueLabels(marks, [['60', '-40']])

		const [up, down] = labels

		const [upMark, downMark] = marks[0] ?? []

		const middle = (mark: BarMark | null) => ({
			x: ((mark?.x ?? 0) + (mark?.x1 ?? 0)) / 2,
			y: ((mark?.top ?? 0) + (mark?.bottom ?? 0)) / 2,
		})

		expect(placement).toBe('inside')

		expect(up).toMatchObject(middle(upMark ?? null))

		expect(down).toMatchObject(middle(downMark ?? null))
	})

	it('sets a label in from the baseline end at start, and from the far end at end', () => {
		const marks = barMarks([[60, -40]], band, map, 100, 'vertical', true)

		const at = (position: 'start' | 'end') =>
			barValueLabels(marks, [['60', '-40']], { position }).labels.map((label) => label.y)

		// The baseline is at 100. The rising bar ends at 40, and the falling bar at 140.
		expect(at('start')).toEqual([100 - 8 - 8, 100 + 8 + 8])

		expect(at('end')).toEqual([40 + 8 + 8, 140 - 8 - 8])
	})

	it('draws no label where one does not fit inside and no frame is given', () => {
		// The default bars are 24 wide: too narrow for a label of four characters.
		expect(barValueLabels(barMarks([[60]], band, map, 100), [['100%']])).toEqual({
			placement: null,
			labels: [],
		})
	})

	it('moves every label outside where one bar is too short, never a mix', () => {
		// A thick bar of 10 is too short for the label line and its insets; the bar of 60 is not.
		const marks = barMarks([[10, 60]], band, map, 100, 'vertical', true)

		const { placement, labels } = barValueLabels(marks, [['10', '60']], { frame })

		expect(placement).toBe('outside')

		// Each label sits the gap and half its line past the top of its bar.
		expect(labels.map((label) => label.y)).toEqual([90 - LABEL_GAP - 8, 40 - LABEL_GAP - 8])
	})

	it('moves every label outside where the bars are too narrow, and below a falling bar', () => {
		// The default bars are 24 wide; the band step of 100 holds the label across.
		const marks = barMarks([[60, -40]], band, map, 100)

		const { placement, labels } = barValueLabels(marks, [['100%', '-40%']], { frame })

		expect(placement).toBe('outside')

		expect(labels.map((label) => label.y)).toEqual([40 - LABEL_GAP - 8, 140 + LABEL_GAP + 8])
	})

	it('draws no label where one fits neither inside nor outside', () => {
		const marks = barMarks([[10, 60]], band, map, 100, 'vertical', true)

		// The frame ends at the top of the bar of 60, so its label has no room past it.
		expect(
			barValueLabels(marks, [['10', '60']], { frame: { ...frame, y: 40, height: 160 } }).placement,
		).toBeNull()

		// A label wider than the band step would meet the label of the next bar.
		expect(barValueLabels(marks, [['10', '1234567890ab']], { frame }).placement).toBeNull()
	})

	it('keeps stacked labels inside or draws none', () => {
		const marks = barMarks([[10, 60]], band, map, 100, 'vertical', true)

		expect(barValueLabels(marks, [['10', '60']], { frame, stacked: true }).placement).toBeNull()
	})

	it('reads in from the baseline of a horizontal bar at start, either way, and centers across it', () => {
		const horizontal = bandScale({ count: 1, range: [0, 40] })

		const marks = barMarks([[-60]], horizontal, (value) => 100 + value, 100, 'horizontal')

		const {
			labels: [label],
		} = barValueLabels(marks, [['-60']], { orientation: 'horizontal', position: 'start' })

		const [mark] = marks[0] ?? []

		// Three characters of TICK_CHAR_WIDTH, and the inset, in from the baseline at 100.
		expect(label).toMatchObject({
			x: 100 - BAR_LABEL_INSET - (3 * TICK_CHAR_WIDTH) / 2,
			y: ((mark?.top ?? 0) + (mark?.bottom ?? 0)) / 2,
		})
	})

	it('sets an outside label past the end of a horizontal bar', () => {
		const horizontal = bandScale({ count: 1, range: [0, 40] })

		// A bar of 10 is too short along for the label of three characters.
		const marks = barMarks([[10]], horizontal, (value) => 100 + value, 100, 'horizontal')

		const {
			placement,
			labels: [label],
		} = barValueLabels(marks, [['10%']], { orientation: 'horizontal', frame })

		expect(placement).toBe('outside')

		expect(label?.x).toBe(110 + LABEL_GAP + (3 * TICK_CHAR_WIDTH) / 2)
	})
})

describe('valueLabelBoxes', () => {
	const band = bandScale({ count: 2, range: [0, 200] })

	const frame = { x: 0, y: 0, width: 200, height: 200 }

	it('gives the box and the category of each label, outside or inside its bar', () => {
		const marks = barMarks([[10]], band, (value) => 100 - value, 100, 'vertical', true)

		const [box] = valueLabelBoxes(barValueLabels(marks, [['10']], { frame }))

		// Two characters wide, over the bar that ends at 90.
		expect(box).toEqual({
			kind: 'bar-value',
			datum: 0,
			x0: 50 - TICK_CHAR_WIDTH,
			x1: 50 + TICK_CHAR_WIDTH,
			y0: 90 - LABEL_GAP - 16,
			y1: 90 - LABEL_GAP,
		})

		const inside = barMarks([[60]], band, (value) => 100 - value, 100, 'vertical', true)

		// Centered in the bar from 40 to 100.
		expect(valueLabelBoxes(barValueLabels(inside, [['60']], { frame }))).toEqual([
			{
				kind: 'bar-value',
				datum: 0,
				x0: 50 - TICK_CHAR_WIDTH,
				x1: 50 + TICK_CHAR_WIDTH,
				y0: 70 - 8,
				y1: 70 + 8,
			},
		])
	})
})

describe('barValueHeadroom', () => {
	it('keeps the room of an outside label past each extreme', () => {
		expect(barValueHeadroom(['10', '60'], 'vertical')).toEqual({
			ceiling: LABEL_GAP + 16 + 1,
			floor: LABEL_GAP + 16 + 1,
		})

		// A horizontal chart keeps the widest label.
		expect(barValueHeadroom(['10', '100%'], 'horizontal')?.ceiling).toBe(
			LABEL_GAP + 4 * TICK_CHAR_WIDTH + 1,
		)

		expect(barValueHeadroom([], 'vertical')).toBeUndefined()
	})
})

describe('stackedBarMarks', () => {
	// A single-category band; map inverts value → y so a taller value sits higher.
	const band = bandScale({ count: 1, range: [0, 100] })

	const map = (value: number) => 100 - value

	it('stacks each series onto the running total in one shared column', () => {
		const [lower, upper] = stackedBarMarks([[40], [30]], band, map)

		const bottom = lower?.[0]

		const top = upper?.[0]

		// Both segments occupy the same band slot: one column, not a group.
		expect(top?.x).toBe(bottom?.x)

		expect(top?.x1).toBe(bottom?.x1)

		// The second series rides the first: its span sits above, meeting at the
		// cumulative boundary (map(40) = 60).
		expect(bottom?.bottom).toBe(map(0))

		expect(bottom?.top).toBe(map(40))

		expect(top?.bottom).toBe(map(40))

		expect(top?.top).toBe(map(70))
	})

	it('rounds only the outermost segment and squares the ones within', () => {
		const [lower, upper] = stackedBarMarks([[40], [30]], band, map)

		// The topmost segment keeps the rounded data end; inner segments are square.
		expect(upper?.[0]?.d).toContain('A ')

		expect(lower?.[0]?.d).not.toContain('A ')
	})

	it('shrinks the gaps of a thin segment with its length', () => {
		// The middle segment is 3 px long, between two gaps of 2 px. Its gaps take
		// half of its length: 0.75 px at each end.
		const [, middle] = stackedBarMarks([[40], [3], [30]], band, map)

		expect(middle?.[0]?.d).toBe('M 38 59.25 L 38 57.75 L 62 57.75 L 62 59.25 Z')

		// The hit span keeps the full edges.
		expect(middle?.[0]?.top).toBe(map(43))

		expect(middle?.[0]?.bottom).toBe(map(40))
	})

	it('takes no segment for a null, zero, or negative value', () => {
		const [row] = stackedBarMarks(
			[[null, 0, -5, 20]],
			bandScale({ count: 4, range: [0, 400] }),
			map,
		)

		expect(row?.[0]).toBeNull()

		expect(row?.[1]).toBeNull()

		expect(row?.[2]).toBeNull()

		expect(row?.[3]).not.toBeNull()
	})

	it('caps the column at the spec thickness by default and fills the band under thick', () => {
		const [capped] = stackedBarMarks([[40]], band, map)

		const [full] = stackedBarMarks([[40]], band, map, 'vertical', true)

		expect((capped?.[0]?.x1 ?? 0) - (capped?.[0]?.x ?? 0)).toBe(24)

		expect((full?.[0]?.x1 ?? 0) - (full?.[0]?.x ?? 0)).toBe(band.width)
	})
})

describe('stackedBarSnaps', () => {
	const band = bandScale({ count: 1, range: [0, 100] })

	const map = (value: number) => 100 - value

	it('reads each segment cumulative top, not the from-zero value positions', () => {
		const marks = stackedBarMarks([[40], [30]], band, map)

		// Bottom segment tops at its own value (map(40)); the second rides it and
		// tops at the running total (map(70)), not map(30), the from-zero position
		// the shared snap points would carry.
		expect(stackedBarSnaps(marks, [0, 1], 1).points).toEqual([[map(40), map(70)]])
	})

	it('names each stop series by its stack order, dropping the same gaps', () => {
		const marks = stackedBarMarks([[40], [0], [30]], band, map)

		// The zero-valued middle series takes no segment, so it drops from both the
		// positions and the parallel series list, keeping the two aligned.
		expect(stackedBarSnaps(marks, [0, 1, 2], 1)).toEqual({
			points: [[map(40), map(70)]],
			series: [[0, 2]],
		})
	})
})
