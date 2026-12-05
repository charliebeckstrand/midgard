// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { FLOOR_LABEL_PAD, TICK_CHAR_WIDTH } from '../../modules/chart/engine/chart-constants'
import { rowFit } from '../../modules/chart/engine/chart-label-fit'
import { lengthAt, prepaintSteps } from '../../modules/chart/engine/chart-prepaint/engine'
import { scatterScene } from '../../modules/chart/engine/chart-prepaint/scatter'
import { TICK_TEXT_STYLE, tableTextWidth } from '../../modules/chart/engine/chart-text-width'
import { chartPolicy } from '../../modules/chart/engine/chart-tier'
import {
	scatterDrawing,
	scatterMetas,
	scatterScales,
} from '../../modules/chart/scatter-chart/scatter-chart-layout'

/**
 * The error of a fitted coordinate, in px. The fit gives each coordinate to the
 * tolerance of the step search, so a larger error is a decision that the steps
 * do not name.
 */
const FIT_ERROR = 0.05

/** The height of the box at a width: a 16:9 ratio, as a scatter takes by default. */
const heightAt = (width: number) => (width * 9) / 16

const DATA = [
	{ x: 1, y: 4, z: 1 },
	{ x: 3, y: 9, z: 8 },
	{ x: 6, y: 2, z: 30 },
	{ x: 9, y: 7, z: 100 },
]

const source = {
	visible: scatterMetas(DATA, [{ xKey: 'x', yKey: 'y', sizeKey: 'z' }]),
	draw: true,
	axes: {},
	formatValue: undefined,
	locale: 'en-US',
}

/** The drawing of the bubbles at a box, with the policy of a box of that size. */
const drawingAt = (width: number, height: number) =>
	scatterDrawing(source, { width, height, policy: chartPolicy(width, heightAt(width)) })

describe('scatterScene', () => {
	it('fits the center and the radius of each bubble at each width of its step', () => {
		const steps = prepaintSteps(scatterScene({ heightAt, drawingAt }))

		expect(steps.length).toBeGreaterThan(1)

		// The largest bubble grows with the box, so the fit must carry the radius.
		const largest = (width: number) =>
			Math.max(...(drawingAt(width, heightAt(width)).series[0]?.marks ?? []).map((mark) => mark.r))

		expect(largest(2400)).toBeGreaterThan(largest(640))

		for (const width of [120, 260, 400, 640, 900, 1400, 2400]) {
			const step = steps.findLast((entry) => entry.from <= width)

			const fitted = step?.scene?.flatMap((part) => (part.kind === 'disc' ? [part] : [])) ?? []

			const marks = drawingAt(width, heightAt(width)).series[0]?.marks ?? []

			expect(fitted).toHaveLength(marks.length)

			fitted.forEach((part, index) => {
				const mark = marks[index]

				const at = (name: 'cx' | 'cy' | 'r') => lengthAt(part.at[name], width, heightAt(width))

				expect(at('cx')).toBeNear(mark?.x ?? Number.NaN, FIT_ERROR)

				expect(at('cy')).toBeNear(mark?.y ?? Number.NaN, FIT_ERROR)

				expect(at('r')).toBeNear(mark?.r ?? Number.NaN, FIT_ERROR)
			})
		}
	})
})

describe('scatterDrawing labels', () => {
	// Plain discs, whose reach is less than the room of a floor label.
	const visible = scatterMetas(DATA, [{ xKey: 'x', yKey: 'y' }])

	const plain = { ...source, visible }

	const at = (width: number, height: number) =>
		scatterDrawing(plain, { width, height, policy: chartPolicy(width, height) })

	it('labels both axes of a narrow box and of a short box', () => {
		expect(at(300, 240).labels).toEqual({ x: true, y: true })

		expect(at(480, 120).labels).toEqual({ x: true, y: true })
	})

	// Wide x values, whose labels crowd a narrow row at the tick target of the tier.
	const wide = scatterMetas(
		[
			{ x: 1200, y: 12000 },
			{ x: 5200, y: 48200 },
			{ x: 3100, y: 30500 },
		],
		[{ xKey: 'x', yKey: 'y' }],
	)

	const scalesAt = (labelAxis: 'y' | undefined, formatX: (value: number) => string) =>
		scatterScales({
			visible: wide,
			frameWidth: 160,
			frameHeight: 240,
			ceiling: 0,
			axes: true,
			spark: false,
			labelAxis,
			policy: chartPolicy(160, 240),
			pins: {},
			format: String,
			formatX,
			spacing: { x: undefined, y: undefined },
		})

	const tickWidth = tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH).width

	it('thins the x ticks of a narrow, tall box until their labels clear', () => {
		const drawing = scatterDrawing(
			{ ...source, visible: wide },
			{ width: 160, height: 240, policy: chartPolicy(160, 240) },
		)

		// With no x labels, the x axis keeps the ticks of the tier's target.
		const unthinned = scalesAt('y', String).xTicks

		expect(drawing.labels).toEqual({ x: true, y: true })

		expect(drawing.xTicks.length).toBeGreaterThanOrEqual(2)

		expect(drawing.xTicks.length).toBeLessThan(unthinned.length)

		expect(rowFit(drawing.xTicks, tickWidth)).toBeDefined()
	})

	it('draws no x labels where no count of ticks clears', () => {
		const scales = scalesAt(undefined, String)

		expect(scales.labels).toEqual({ x: false, y: true })

		// The axis keeps the ticks of the tier's target, for its gridlines.
		expect(scales.xTicks).toHaveLength(scalesAt('y', String).xTicks.length)
	})

	it('keeps room under the floor tick of the y axis where the x row drops', () => {
		const scales = scatterScales({
			visible,
			frameWidth: 480,
			frameHeight: 120,
			ceiling: 0,
			axes: true,
			spark: false,
			labelAxis: 'y',
			policy: chartPolicy(480, 120),
			pins: {},
			format: String,
			formatX: String,
			spacing: { x: undefined, y: undefined },
		})

		const floor = Math.max(...scales.yTicks.map((tick) => tick.at))

		expect(120 - floor).toBeGreaterThanOrEqual(FLOOR_LABEL_PAD)
	})
})

describe('scatterDrawing in a grown frame', () => {
	it('keeps the y ticks of the height of the policy', () => {
		const ticksAt = (width: number, height: number) =>
			drawingAt(width, height).yTicks.map((tick) => tick.label)

		for (const width of [180, 200, 240]) {
			const ticks = ticksAt(width, heightAt(width))

			// A parent that grows the box, such as a `flex-1` chart in a taller
			// column, gives the excess to the plot and not to the ticks. The server
			// draws the ticks of the ratio box, so the measured drawing keeps them.
			for (let height = Math.ceil(heightAt(width)); height <= heightAt(width) * 2; height += 4) {
				expect(ticksAt(width, height)).toEqual(ticks)
			}
		}
	})
})
