// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	BAND_LABEL_HEIGHT,
	GUTTER_GAP,
	GUTTER_MAX,
	LEGIBLE_CHARS,
	TICK_CHAR_WIDTH,
} from '../../modules/chart/engine/chart-constants'
import {
	type ChartLabelAxes,
	type ChartLabelAxis,
	type ChartLabelShown,
	clearTicks,
	fitTicks,
	gutterLabelRoom,
	labelFit,
	labelLayout,
	oneAxisOrder,
	rowLabels,
	thinStep,
} from '../../modules/chart/engine/chart-label-fit'
import {
	ELLIPSIS,
	estimateTextFit,
	graphemeEnds,
	TICK_TEXT_STYLE,
	tableTextFit,
} from '../../modules/chart/engine/chart-text-width'

/** The cut that the server makes: the table of text widths, else the estimate. */
const cut = (text: string, maxWidth: number) =>
	tableTextFit(text, TICK_TEXT_STYLE, maxWidth) ?? estimateTextFit(text, TICK_CHAR_WIDTH, maxWidth)

const width = (text: string) => cut(text, Number.POSITIVE_INFINITY).width

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const TEAM = [
	'Mahonri Moriancumer',
	'Alexandra Ivanova',
	'Bo Chen',
	'Priya Natarajan',
	'Sam Okafor',
]

const YEARS = Array.from({ length: 24 }, (_, index) => String(2001 + index))

/** The longest axis that a sweep reads, in px. */
const SWEEP_LENGTH = 1200

/** The fit of `axis` at each whole length from 0 to {@link SWEEP_LENGTH}. */
function sweep(axis: Omit<ChartLabelAxis, 'length'>) {
	return Array.from({ length: SWEEP_LENGTH + 1 }, (_, length) => labelFit({ ...axis, length }, cut))
}

describe('labelFit: ordered labels along the axis', () => {
	it('keeps each label where each fits', () => {
		expect(labelFit({ kind: 'ordered', labels: YEARS, length: 2000 }, cut)).toEqual({
			step: 1,
			width: Math.max(...YEARS.map(width)),
		})
	})

	it('thins so that two shown labels never overlap', () => {
		const widest = Math.max(...YEARS.map(width))

		for (const length of [120, 240, 360, 480]) {
			const fit = labelFit({ kind: 'ordered', labels: YEARS, length }, cut)

			expect(fit).toBeDefined()

			// Neighbor centers of the shown labels sit `step` slots apart.
			expect(((fit?.step ?? 0) * length) / YEARS.length).toBeGreaterThanOrEqual(widest + GUTTER_GAP)
		}
	})

	it('shows no labels where fewer than two fit', () => {
		const widest = Math.max(...YEARS.map(width))

		expect(
			labelFit({ kind: 'ordered', labels: YEARS, length: widest + GUTTER_GAP }, cut),
		).toBeUndefined()

		expect(
			labelFit({ kind: 'ordered', labels: YEARS, length: 2 * (widest + GUTTER_GAP) }, cut),
		).toBeDefined()
	})

	it('steps by one label on an axis with no end', () => {
		expect(
			labelFit({ kind: 'ordered', labels: YEARS, length: Number.POSITIVE_INFINITY }, cut)?.step,
		).toBe(1)
	})

	it('shows a lone label in any room', () => {
		expect(labelFit({ kind: 'ordered', labels: ['2024'], length: 0 }, cut)).toEqual({
			step: 1,
			width: width('2024'),
		})
	})
})

describe('labelFit: ordered labels stacked along the axis', () => {
	it('thins by the line of a label', () => {
		const fit = labelFit(
			{ kind: 'ordered', labels: YEARS, length: 6 * BAND_LABEL_HEIGHT, across: 80 },
			cut,
		)

		expect(fit?.step).toBe(thinStep(YEARS.length, 6 * BAND_LABEL_HEIGHT, BAND_LABEL_HEIGHT))
	})

	it('never cuts an ordered label to fit across the axis', () => {
		const widest = Math.max(...YEARS.map(width))

		expect(
			labelFit({ kind: 'ordered', labels: YEARS, length: 1000, across: widest - 1 }, cut),
		).toBeUndefined()

		expect(
			labelFit({ kind: 'ordered', labels: YEARS, length: 1000, across: widest }, cut),
		).toBeDefined()
	})
})

describe('labelFit: names along the axis', () => {
	it('shows each name whole where each fits', () => {
		expect(labelFit({ kind: 'names', labels: MONTHS, length: 1200 }, cut)).toEqual({
			step: 1,
			width: Math.max(...MONTHS.map(width)),
		})
	})

	it('never thins names', () => {
		for (const fit of sweep({ kind: 'names', labels: MONTHS })) {
			if (fit) expect(fit.step).toBe(1)
		}
	})

	it('cuts each name to its room, and keeps the legible characters', () => {
		const length = 5 * 80

		const fit = labelFit({ kind: 'names', labels: TEAM, length }, cut)

		expect(fit?.width).toBe(length / TEAM.length - GUTTER_GAP)

		for (const name of TEAM) {
			const { text, width: drawn } = cut(name, fit?.width ?? 0)

			expect(drawn).toBeLessThanOrEqual(fit?.width ?? 0)

			expect(
				text === name ||
					graphemeEnds(text.slice(0, -ELLIPSIS.length).replaceAll(' ', '')).length >= LEGIBLE_CHARS,
			).toBe(true)
		}
	})

	it('shows no names where a cut would be a stub', () => {
		expect(labelFit({ kind: 'names', labels: TEAM, length: 5 * 30 }, cut)).toBeUndefined()
	})

	it('shows a short name whole, or not at all', () => {
		const widest = Math.max(...MONTHS.map(width))

		const room = (widest + GUTTER_GAP) * MONTHS.length

		expect(labelFit({ kind: 'names', labels: MONTHS, length: room }, cut)).toEqual({
			step: 1,
			width: widest,
		})

		expect(
			labelFit({ kind: 'names', labels: MONTHS, length: room - MONTHS.length }, cut),
		).toBeUndefined()
	})

	it('shows no names where two cuts read the same', () => {
		const twins = ['Alexander', 'Alexandra']

		// A room that keeps six characters gives two cuts of `Alexan…`.
		const six = cut('Alexander', width('Alexan') + width(ELLIPSIS)).width

		expect(
			labelFit({ kind: 'names', labels: twins, length: 2 * (six + GUTTER_GAP) }, cut),
		).toBeUndefined()

		expect(
			labelFit(
				{ kind: 'names', labels: twins, length: 2 * (width('Alexander') + GUTTER_GAP) },
				cut,
			),
		).toEqual({ step: 1, width: width('Alexander') })
	})

	it('does not count a space as a legible character', () => {
		const spaced = ['A B C D E F G', 'Q R S T U V W']

		// A room that keeps `A B C` keeps five characters, but three letters.
		const room = cut('A B C D E F G', width('A B C') + width(ELLIPSIS)).width

		expect(
			labelFit({ kind: 'names', labels: spaced, length: 2 * (room + GUTTER_GAP) }, cut),
		).toBeUndefined()
	})

	it('keeps names that repeat in the data', () => {
		expect(labelFit({ kind: 'names', labels: ['North', 'North'], length: 400 }, cut)).toBeDefined()
	})
})

describe('labelFit: names stacked along the axis', () => {
	it('cuts each name to the room across the axis', () => {
		const across = gutterLabelRoom(300)

		const fit = labelFit({ kind: 'names', labels: TEAM, length: 400, across }, cut)

		expect(fit).toEqual({ step: 1, width: across })
	})

	it('shows no names where a row is shorter than a line', () => {
		const length = TEAM.length * BAND_LABEL_HEIGHT

		expect(
			labelFit({ kind: 'names', labels: TEAM, length: length - 1, across: 400 }, cut),
		).toBeUndefined()

		expect(labelFit({ kind: 'names', labels: TEAM, length, across: 400 }, cut)).toBeDefined()
	})
})

describe('labelFit: more room never takes labels away', () => {
	const AXES: Omit<ChartLabelAxis, 'length'>[] = [
		{ kind: 'ordered', labels: YEARS },
		{ kind: 'ordered', labels: YEARS, across: 40 },
		{ kind: 'names', labels: MONTHS },
		{ kind: 'names', labels: TEAM },
		{ kind: 'names', labels: ['Alexander', 'Alexandra', 'Bardasbryetankanoptelyzdranamste'] },
		{ kind: 'names', labels: TEAM, across: 80 },
	]

	it.each(AXES)('holds for $kind labels $labels.0 and on, $across px across', (axis) => {
		const fits = sweep(axis)

		for (const [length, fit] of fits.entries()) {
			const prev = fits[length - 1]

			if (!prev) continue

			expect(fit, `the fit at ${length} px`).toBeDefined()

			expect(fit?.step ?? 0).toBeLessThanOrEqual(prev.step)

			expect(fit?.width ?? 0).toBeGreaterThanOrEqual(prev.width)
		}
	})
})

describe('gutterLabelRoom', () => {
	it('takes a share of a narrow frame', () => {
		expect(gutterLabelRoom(240)).toBe(240 / 3 - GUTTER_GAP)
	})

	it('stops at the widest gutter', () => {
		expect(gutterLabelRoom(1200)).toBe(GUTTER_MAX - GUTTER_GAP)
	})
})

describe('oneAxisOrder', () => {
	// The x labels of a vertical chart take height, and its y labels take width.
	const WIDE = { x: 180, y: 320 }

	const TALL = { x: 320, y: 180 }

	it('tries the names, then the other axis', () => {
		expect(oneAxisOrder({ kinds: { x: 'names', y: 'ordered' }, sides: WIDE })).toEqual(['x', 'y'])

		expect(oneAxisOrder({ kinds: { x: 'ordered', y: 'names' }, sides: WIDE })).toEqual(['y', 'x'])
	})

	it('puts the priority of the caller before the names', () => {
		expect(
			oneAxisOrder({ kinds: { x: 'names', y: 'ordered' }, sides: WIDE, priority: 'y' }),
		).toEqual(['y', 'x'])
	})

	it('starts at the names at a priority of false', () => {
		expect(
			oneAxisOrder({ kinds: { x: 'ordered', y: 'names' }, sides: WIDE, priority: false }),
		).toEqual(['y', 'x'])
	})

	it('gives way on the shorter side of the plot between two axes of one kind', () => {
		expect(oneAxisOrder({ kinds: { x: 'ordered', y: 'ordered' }, sides: WIDE })).toEqual(['y', 'x'])

		expect(oneAxisOrder({ kinds: { x: 'ordered', y: 'ordered' }, sides: TALL })).toEqual(['x', 'y'])
	})
})

describe('labelLayout', () => {
	/** A plan whose names are on x, so x shows its labels alone first. */
	const makePlan = (priority?: false) => ({
		kinds: { x: 'names', y: 'ordered' } as const,
		sides: { x: 180, y: 320 },
		priority,
	})

	/** A layout that shows the labels in `shown`, by the axes that it labels. */
	const makeLayouts = (shown: Partial<Record<ChartLabelAxes, Partial<ChartLabelShown>>>) => ({
		at: (axes: ChartLabelAxes, alone: boolean) => ({
			axes,
			alone,
			x: false,
			y: false,
			...shown[axes],
		}),
		labeled: (layout: ChartLabelShown) => layout,
	})

	it('labels both axes where both show together', () => {
		const { at, labeled } = makeLayouts({ both: { x: true, y: true } })

		expect(labelLayout(makePlan(), at, labeled).axes).toBe('both')
	})

	it('labels the first axis that shows alone', () => {
		const { at, labeled } = makeLayouts({
			both: { y: true },
			x: { x: true, y: true },
			y: { y: true },
		})

		expect(labelLayout(makePlan(), at, labeled).axes).toBe('x')
	})

	it('falls back to the other axis', () => {
		const { at, labeled } = makeLayouts({ both: { y: true }, y: { y: true } })

		expect(labelLayout(makePlan(), at, labeled)).toMatchObject({ axes: 'y', alone: true })
	})

	it('lays out no labels where no axis shows its labels alone', () => {
		const { at, labeled } = makeLayouts({ both: { y: true } })

		expect(labelLayout(makePlan(), at, labeled).axes).toBe('none')
	})

	it('lays out again with the labels that both axes show, at a priority of false', () => {
		const { at, labeled } = makeLayouts({ both: { y: true }, x: { x: true }, y: { y: true } })

		expect(labelLayout(makePlan(false), at, labeled)).toMatchObject({ axes: 'y', alone: false })
	})

	it('tries each axis in the room of the other where neither shows, at a priority of false', () => {
		const { at, labeled } = makeLayouts({ x: { x: true } })

		expect(labelLayout(makePlan(false), at, labeled)).toMatchObject({ axes: 'x', alone: false })
	})

	it('keeps the axis that shows its labels at a priority of false', () => {
		const axes: [ChartLabelAxes, boolean][] = []

		const { at, labeled } = makeLayouts({ both: { y: true }, x: { x: true }, y: { y: true } })

		labelLayout(
			makePlan(false),
			(labels, alone) => {
				axes.push([labels, alone])

				return at(labels, alone)
			},
			labeled,
		)

		expect(axes).toEqual([
			['both', false],
			['y', false],
		])
	})

	it('lays each layout out once', () => {
		const axes: [ChartLabelAxes, boolean][] = []

		const { at, labeled } = makeLayouts({ y: { y: true } })

		labelLayout(
			makePlan(),
			(labels, alone) => {
				axes.push([labels, alone])

				return at(labels, alone)
			},
			labeled,
		)

		expect(axes).toEqual([
			['both', false],
			['x', true],
			['y', true],
		])
	})
})

describe('clearTicks', () => {
	/** A row of `count` ticks, `gap` px apart, each labeled `label`. */
	const row = (count: number, gap: number, label = '1,000') =>
		Array.from({ length: count }, (_, index) => ({ at: index * gap, label, key: index }))

	const wide = width('1,000') + GUTTER_GAP

	it('takes the largest target whose labels clear', () => {
		const ticksAt = (target: number) => row(target + 1, target > 3 ? wide / 2 : wide)

		expect(clearTicks(ticksAt, (ticks) => [ticks], 6, width)).toHaveLength(4)
	})

	it('keeps a row of one label at the target, where nothing thinned', () => {
		expect(
			clearTicks(
				() => row(1, 0),
				(ticks) => [ticks],
				4,
				width,
			),
		).toHaveLength(1)
	})

	it('does not thin a row to fewer than two labels', () => {
		const ticksAt = (target: number) => row(target > 2 ? target : target - 1, wide / 2)

		expect(clearTicks(ticksAt, (ticks) => [ticks], 4, width)).toBeUndefined()
	})
})

describe('rowLabels', () => {
	/** `count` ticks `gap` px apart from `start`, each labeled `label`. */
	const makeRow = (count: number, start: number, gap: number, label: string) =>
		Array.from({ length: count }, (_, index) => ({ at: start + index * gap, label, key: index }))

	it('anchors a label that would pass an edge of the frame inward', () => {
		const ticks = makeRow(3, 10, 140, '2,000,000')

		const placed = rowLabels(ticks, { step: 1, width: width('2,000,000') }, 'ordered', cut, 300)

		expect(placed?.ticks.map((tick) => tick.anchor)).toEqual(['start', undefined, 'end'])
	})

	it('raises the step of an ordered row until its anchored labels clear', () => {
		const label = '2,000,000'

		const ticks = makeRow(9, 4, width(label) + GUTTER_GAP, label)

		const frame = 8 * (width(label) + GUTTER_GAP) + 8

		const placed = rowLabels(ticks, { step: 1, width: width(label) }, 'ordered', cut, frame)

		expect(placed?.fit.step).toBeGreaterThan(1)
	})

	it('keeps the step of a row of names', () => {
		const ticks = makeRow(3, 50, 50, 'North')

		expect(rowLabels(ticks, { step: 1, width: 40 }, 'names', cut, 200)?.fit.step).toBe(1)
	})

	it('gives no labels without a fit', () => {
		expect(rowLabels(makeRow(3, 50, 50, 'A'), undefined, 'names', cut, 200)).toBeUndefined()
	})
})

describe('fitTicks', () => {
	const ticks = Array.from({ length: 5 }, (_, index) => ({ at: index, label: '', key: index }))

	it('keeps every step-th tick', () => {
		expect(fitTicks(ticks, { step: 2, width: 0 }).map((tick) => tick.key)).toEqual([0, 2, 4])
	})

	it('keeps no tick without a fit', () => {
		expect(fitTicks(ticks, undefined)).toEqual([])
	})
})
