import { ArrowUp } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { Badge } from '../../components/badge'
import { AreaChart, BarChart, LineChart } from '../../modules/chart'
import {
	BAR_LABEL_HEIGHT,
	CALLOUT_HEIGHT,
	CALLOUT_ROOM,
} from '../../modules/chart/engine/chart-constants'
import type { ChartReferenceCallout } from '../../modules/chart/engine/chart-reference'
import { allBySlot, bySlot, expectAnnouncement, fireEvent, getSlot, renderUI } from '../helpers'
import { CHART_RECEDE } from '../helpers/recede'

/**
 * The callout of a category reference (`mark: 'callout'`). The placement of a
 * badge is in `geometry/chart-callout-geometry.test.ts`. Its paint under forced
 * colors is in `browser/forced/chart-callout.test.tsx`.
 */

const DATA = [
	{ member: 'Maya', completed: 19 },
	{ member: 'Priya', completed: 87 },
	{ member: 'Alex', completed: 34 },
]

const SERIES = [{ xKey: 'member', yKey: 'completed', yName: 'Completed' }] as const

const UP: ChartReferenceCallout = {
	category: 'Priya',
	label: '12%',
	description: 'Up 12% on last week',
	mark: 'callout',
	icon: ArrowUp,
}

type ChartOptions = Partial<Parameters<typeof BarChart<(typeof DATA)[number]>>[0]>

function bar(options: ChartOptions = {}) {
	return renderUI(
		<BarChart
			aria-label="Items completed"
			data={DATA}
			series={[...SERIES]}
			width={400}
			{...options}
		/>,
	)
}

/** The top of the plot, from its gridline at the top of the value axis. */
function plotTop(container: HTMLElement): number {
	const lines = [...container.querySelectorAll('[data-slot=chart-grid-lines] line')]

	expect(lines.length).toBeGreaterThan(0)

	return Math.min(...lines.map((line) => Number(line.getAttribute('y1'))))
}

describe('chart callout', () => {
	it('draws its label and its icon in a badge over the bar of its category, and no rule', () => {
		const { container } = bar({ references: [UP] })

		const callout = getSlot(container, 'chart-callout')

		const badge = getSlot(callout, 'badge')

		expect(badge.textContent).toBe('12%')

		expect(bySlot(badge, 'icon')).not.toBeNull()

		// Its bottom edge centers on its anchor, over the bar.
		expect(callout.style.translate).toBe('-50% -100%')

		expect(bySlot(container, 'chart-reference-line')).toBeNull()

		// The badge takes no pointer, and no text reads it: the readout carries its label.
		expect(getSlot(container, 'chart-callouts').style.pointerEvents).toBe('none')

		expect(getSlot(container, 'chart-layer')).toHaveAttribute('aria-hidden', 'true')
	})

	it('takes the variant and the palette color of a badge', () => {
		const soft: ChartReferenceCallout = { ...UP, icon: undefined, variant: 'soft', color: 'green' }

		const { container } = bar({ references: [soft] })

		const plain = renderUI(
			<Badge size="xs" radius="full" variant="soft" color="green">
				12%
			</Badge>,
		)

		const classes = (element: Element) => new Set(element.getAttribute('class')?.split(' '))

		const badge = classes(getSlot(container, 'badge'))

		expect([...classes(getSlot(plain.container, 'badge'))].every((name) => badge.has(name))).toBe(
			true,
		)

		expect(bySlot(getSlot(container, 'badge'), 'icon')).toBeNull()
	})

	it('keeps room for the badge past the end of the value axis, and the axis keeps its pinned end', () => {
		const without = bar({ axes: { y: { max: 100 } } })

		const top = plotTop(without.container)

		without.unmount()

		const { container } = bar({ axes: { y: { max: 100 } }, references: [UP] })

		expect(plotTop(container)).toBe(Math.max(top, CALLOUT_ROOM))

		const ticks = [...container.querySelectorAll('[data-slot=chart-axis-y] text')].map(
			(tick) => tick.textContent,
		)

		expect(ticks.at(-1)).toBe('100')
	})

	it('takes no legend chip and no standing label, while a value rule keeps both', () => {
		const reference = [UP, { value: 70, label: 'Target' }]

		const chips = bar({ legend: { references: true }, references: reference }).container

		expect(allBySlot(chips, 'chart-legend-reference').map((chip) => chip.textContent)).toEqual([
			'Target70',
		])

		const labels = bar({ labels: { references: true }, references: reference }).container

		expect(allBySlot(labels, 'chart-reference-label').map((label) => label.textContent)).toEqual([
			'Target70',
		])
	})

	it('joins the readout of its category, which the keyboard cursor speaks', async () => {
		const { container } = bar({ references: [UP] })

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('Priya, Completed: 87, 12%: Up 12% on last week')
	})

	it('names itself in the visually-hidden list', () => {
		const { container } = bar({ references: [UP] })

		expect(getSlot(container, 'chart-reference-list').textContent).toBe(
			'12%: Priya, Up 12% on last week',
		)
	})

	it('recedes with its category off a held selection', () => {
		const { container } = bar({ references: [UP], selectedCategories: ['Maya'] })

		expect(getSlot(container, 'chart-callout').getAttribute('class')).toContain(CHART_RECEDE)
	})

	it('draws nothing with no label, at a category that draws no mark, or at the spark tier', () => {
		const none = (options: ChartOptions) =>
			allBySlot(bar(options).container, 'chart-callout').length

		expect(none({ references: [{ ...UP, label: '' }] })).toBe(0)

		expect(none({ references: [{ ...UP, category: 'Sam' }] })).toBe(0)

		expect(none({ references: [UP], width: 120 })).toBe(0)
	})

	it('sits past the outermost point of its category on a line chart', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Items completed"
				data={DATA}
				series={[...SERIES]}
				width={400}
				references={[UP]}
			/>,
		)

		expect(allBySlot(container, 'chart-callout')).toHaveLength(1)
	})

	it('sits past the top of the stack on a stacked area chart, whose tooltip takes no snap', () => {
		const { container } = renderUI(
			<AreaChart
				aria-label="Items by state"
				data={[
					{ member: 'Maya', done: 19, open: 10 },
					{ member: 'Priya', done: 87, open: 5 },
				]}
				series={[
					{ xKey: 'member', yKey: 'done', yName: 'Done' },
					{ xKey: 'member', yKey: 'open', yName: 'Open' },
				]}
				stacked
				width={400}
				references={[UP]}
			/>,
		)

		expect(allBySlot(container, 'chart-callout')).toHaveLength(1)
	})

	it('keeps room under the trough for a callout under a falling bar, clear of the category labels', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Change by member"
				data={[
					{ member: 'Maya', change: -80 },
					{ member: 'Priya', change: 20 },
				]}
				series={[{ xKey: 'member', yKey: 'change', yName: 'Change' }]}
				width={400}
				references={[{ category: 'Maya', label: '-12%', mark: 'callout' }]}
			/>,
		)

		const callout = getSlot(container, 'chart-callout')

		// The badge hangs from its anchor, under the bar.
		expect(callout.style.translate).toBe('-50% 0%')

		const bottom = Number.parseFloat(callout.style.top) + CALLOUT_HEIGHT

		const floor = Math.max(
			...[...container.querySelectorAll('[data-slot=chart-grid-lines] line')].map((line) =>
				Number(line.getAttribute('y1')),
			),
		)

		expect(bottom).toBeLessThanOrEqual(floor)
	})

	it('sits past the outside value label of its category', () => {
		// The default bars are too narrow for the values, so every value sits over its bar.
		const { container } = bar({ references: [UP], labels: { values: true } })

		const label = allBySlot(container, 'chart-bar-label').find(
			(entry) => entry.textContent === '87',
		)

		const labelTop = Number(label?.getAttribute('y')) - BAR_LABEL_HEIGHT / 2

		// The anchor is the bottom edge of the badge.
		expect(Number.parseFloat(getSlot(container, 'chart-callout').style.top)).toBeLessThanOrEqual(
			labelTop,
		)
	})

	it('drops a badge that would cover the bar of another category or a rule', () => {
		const DOWN: ChartReferenceCallout = {
			category: 'Maya',
			label: '8%',
			mark: 'callout',
			icon: ArrowUp,
		}

		const callouts = (options: ChartOptions) =>
			allBySlot(bar({ references: [UP, DOWN], ...options }).container, 'chart-callout').map(
				(callout) => callout.textContent,
			)

		// Wide, each badge sits over its own bar, clear of the others.
		expect(callouts({})).toEqual(['12%', '8%'])

		// Narrow and short, the badge over Maya is wider than its band, and meets
		// the bar of Priya.
		expect(callouts({ width: 160, height: 110 })).toEqual(['12%'])

		// A rule across the badge over Maya drops it.
		expect(callouts({ references: [UP, DOWN, { value: 30, label: 'Floor' }] })).toEqual(['12%'])
	})
})
