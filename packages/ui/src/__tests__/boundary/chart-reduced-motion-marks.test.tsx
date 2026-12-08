import { renderHook } from '@testing-library/react'
import type { MotionValue } from 'motion/react'
import { describe, expect, it, vi } from 'vitest'
import { Sparkline } from '../../components/sparkline'
import { useStrokeDraw } from '../../hooks/use-stroke-draw'
import { LineChart } from '../../modules/chart/line-chart'
import { PieChart } from '../../modules/chart/pie-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import { renderUI, stubMatchMedia } from '../helpers'

/**
 * A reduced-motion reader gets the line, scatter, pie and sparkline marks at
 * rest on mount, and the sparkline bars too.
 *
 * The reduced-motion config of motion skips a transform, but the line draw
 * (`pathLength`), the point pop (`r`), and the bar grow of a sparkline
 * (`height`) are no transform. The marks therefore must skip their `initial`
 * state themselves. A stroke that draws itself starts its drawn share at rest
 * instead (`useStrokeDraw`). Motion writes the SVG values after the render, so
 * jsdom cannot read them. The suite reads the `initial` prop and the drawn
 * share that each `motion` element takes instead, keyed by its slot. It needs a
 * module mock, so it sits in `boundary/`.
 */
const initials = vi.hoisted(() => new Map<string, unknown[]>())

/** Whether the frame mounts after the hydration, as `useHydrated` reports. */
const hydration = vi.hoisted(() => ({ client: true }))

vi.mock('../../hooks/use-hydrated', () => ({ useHydrated: () => hydration.client }))

/** The drawn share that each stroke mounts at, keyed by its slot. */
const drawn = vi.hoisted(() => new Map<string, unknown[]>())

vi.mock('motion/react-m', async (importActual) =>
	(await import('../helpers/spy-motion')).spyMotion(await importActual(), (props, tag) => {
		const slot = String(props['data-slot'] ?? tag)

		initials.set(slot, [...(initials.get(slot) ?? []), props.initial])

		const style = props.style as { pathLength?: MotionValue<number> } | undefined

		if (style?.pathLength) drawn.set(slot, [...(drawn.get(slot) ?? []), style.pathLength.get()])
	}),
)

const DATA = [
	{ q: 'Q1', v: 10 },
	{ q: 'Q2', v: 30 },
	{ q: 'Q3', v: 20 },
]

function chart() {
	return (
		<LineChart
			aria-label="Revenue"
			data={DATA}
			series={[{ xKey: 'q', yKey: 'v', yName: 'Revenue' }]}
			width={400}
			animate
			points
		/>
	)
}

describe('animated line marks under reduced motion', () => {
	it('mounts the stroke and the points at rest', () => {
		initials.clear()

		drawn.clear()

		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		renderUI(chart())

		// The count is live, so the checks below can fail.
		expect(initials.get('chart-point')?.length).toBeGreaterThan(0)

		expect(initials.get('chart-point')?.at(-1)).toBe(false)

		expect(drawn.get('chart-line')?.at(-1)).toBe(1)
	})

	// The CSS of the entry window enters the first marks, so Motion holds them at
	// rest. `browser/motion/chart-entry.test.tsx` proves the entry.
	it('leaves the first reveal to CSS for a reader who does not ask for reduced motion', () => {
		initials.clear()

		drawn.clear()

		stubMatchMedia(() => false)

		renderUI(chart())

		// Motion reads `initial` at the mount alone, so the first render decides.
		expect(initials.get('chart-point')?.at(0)).toBe(false)

		expect(drawn.get('chart-line')?.at(0)).toBe(1)
	})
})

const POINTS = [
	{ a: 1, b: 10 },
	{ a: 2, b: 30 },
	{ a: 3, b: 20 },
]

const SLICES = [
	{ source: 'Direct', visits: 40 },
	{ source: 'Search', visits: 25 },
]

/**
 * The `r`, `pathLength`, and `height` keys of every `initial` the marks took.
 * None of them is a transform, so the reduced-motion config does not skip them.
 */
function revealKeys() {
	return [...initials.values()]
		.flat()
		.flatMap((initial) =>
			initial && typeof initial === 'object'
				? Object.keys(initial).filter(
						(key) => key === 'r' || key === 'pathLength' || key === 'height',
					)
				: [],
		)
}

describe('other animated marks under reduced motion', () => {
	it.each([
		[
			'scatter',
			() => (
				<ScatterChart
					aria-label="Scatter"
					data={POINTS}
					series={[{ xKey: 'a', yKey: 'b', yName: 'B' }]}
					width={400}
					animate
				/>
			),
		],
		[
			'pie sweep',
			() => (
				<PieChart
					aria-label="Pie"
					data={SLICES}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					width={300}
					height={200}
					animate
				/>
			),
		],
		['sparkline', () => <Sparkline data={[1, 4, 2, 8, 5]} aria-label="Trend" animate endPoint />],
		[
			'sparkline bars',
			() => <Sparkline data={[1, 4, 2, 8, 5]} shape="bar" aria-label="Trend" animate />,
		],
	])('mounts the %s at rest', (_name, chart) => {
		initials.clear()

		drawn.clear()

		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		renderUI(chart())

		// The count is live, so the check below can fail.
		expect(initials.size).toBeGreaterThan(0)

		expect(revealKeys()).toEqual([])

		expect([...drawn.values()].flat().filter((share) => share !== 1)).toEqual([])
	})
})

/**
 * A first pie leaves its reveal to the CSS of its entry window, and a pie that
 * the server painted rests. Either way Motion mounts the sweep and the labels
 * at rest, for a reader who does not ask for reduced motion.
 */
describe('first pie marks', () => {
	it.each([
		['the client mounts', true],
		['the server painted', false],
	])('mounts the sweep and the labels at rest in a pie that %s', (_name, client) => {
		initials.clear()

		hydration.client = client

		stubMatchMedia(() => false)

		renderUI(
			<PieChart
				aria-label="Pie"
				data={SLICES}
				series={[{ xKey: 'source', yKey: 'visits' }]}
				width={300}
				height={200}
				labels={{ segment: true }}
				animate
			/>,
		)

		hydration.client = true

		expect(initials.get('chart-slice-sweep')?.at(0)).toBe(false)

		expect(initials.get('chart-segment-label')?.at(0)).toBe(false)
	})
})

/**
 * The chart line, the sparkline, and the map line share one stroke draw. A
 * switch to reduced motion mid-draw changes no animation target, so the stroke
 * itself must stop the tween in flight.
 */
describe('a stroke that draws itself, when reduced motion turns on mid-draw', () => {
	it('stops the draw in flight and puts the stroke at its drawn end', () => {
		const { result, rerender } = renderHook(({ still }) => useStrokeDraw(still), {
			initialProps: { still: false },
		})

		const { pathLength } = result.current

		// A share part of the way along, as a tween in flight leaves it.
		pathLength.set(0.4)

		rerender({ still: true })

		expect(pathLength.get()).toBe(1)
	})
})
