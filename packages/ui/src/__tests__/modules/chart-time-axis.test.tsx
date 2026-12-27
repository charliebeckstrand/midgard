import { describe, expect, it } from 'vitest'
import { ComboChart } from '../../modules/chart/combo-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { LocaleProvider } from '../../providers/locale'
import { allBySlot, bySlot, getSlot, renderUI } from '../helpers'

/** A quarter of daily rows keyed by ISO date, `2026-01-01` onward. */
const DAILY = Array.from({ length: 90 }, (_, index) => {
	const date = new Date(2026, 0, 1 + index)

	const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

	return { day: iso, visits: 100 + index }
})

function line(type?: 'category' | 'time') {
	return renderUI(
		<LineChart
			aria-label="Visits by day"
			data={DAILY}
			series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
			width={600}
			axes={type ? { x: { type } } : true}
		/>,
	)
}

/** Twelve rows four minutes apart, from 10:01 to 10:45, keyed by local ISO time. */
const MINUTES = Array.from({ length: 12 }, (_, index) => ({
	at: `2026-06-01T10:${String(1 + index * 4).padStart(2, '0')}`,
	visits: 100 + index,
}))

/** The same chart over a single June date, under an explicit ambient locale. */
function localized(locale: string) {
	return renderUI(
		<LocaleProvider locale={locale}>
			<LineChart
				aria-label="Visits by day"
				data={[
					{ day: '2026-06-10', visits: 100 },
					{ day: '2026-06-11', visits: 120 },
				]}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
				width={600}
			/>
		</LocaleProvider>,
	)
}

/** A time axis over one row, keyed by `day`. */
function single(day: string | number) {
	return renderUI(
		<LocaleProvider locale="en-US">
			<LineChart
				aria-label="Visits by day"
				data={[{ day, visits: 100 }]}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
				width={600}
				axes={{ x: { type: 'time' } }}
			/>
		</LocaleProvider>,
	)
}

describe('chart time axis', () => {
	it('writes the label of a single row as a date, never as the raw key', () => {
		const iso = bySlot(single('2026-01-05').container, 'chart-axis-x')?.textContent

		expect(iso).toBe('Jan 5, 2026')

		const epoch = new Date(2026, 0, 5).getTime()

		expect(bySlot(single(epoch).container, 'chart-axis-x')?.textContent).toBe('Jan 5, 2026')
	})

	it('replaces the raw category labels with calendar ticks', () => {
		const time = bySlot(line('time').container, 'chart-axis-x')?.textContent ?? ''

		const category = bySlot(line('category').container, 'chart-axis-x')?.textContent ?? ''

		// The category axis normalizes the date keys to the locale's month/day form
		// and thins them; the time axis lines month boundaries, so the day-precise
		// first key is gone and far fewer labels remain.
		expect(category).toContain('01/01')

		expect(time).not.toContain('01/01')

		expect(time.length).toBeLessThan(category.length)
	})

	it('lines minute ticks over a span that crosses no hour', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Visits by minute"
				data={MINUTES}
				series={[{ xKey: 'at', yKey: 'visits', yName: 'Visits' }]}
				width={600}
				axes={{ x: { type: 'time' } }}
			/>,
		)

		// Hour ticks find no boundary here, and an empty tick list drew a blank axis.
		expect(bySlot(container, 'chart-axis-x')?.textContent).toContain('10:15')
	})

	it.each([
		['40 days of rows six hours apart', 160, 21_600_000, /^Jun \d+$|^Jul \d+$/],
		['five minutes of rows 25 seconds apart', 12, 25_000, /^12:0\d\sAM$/],
	])('labels %s on a narrow chart', (_, count, step, label) => {
		// The span crosses one boundary of the interval nearest the tick target. The
		// row labels are long, so two of them do not fit this width.
		const start = Date.UTC(2026, 5, 2, 0, 1)

		const { container } = renderUI(
			<LocaleProvider locale="en-US" timeZone="UTC">
				<LineChart
					aria-label="Load"
					data={Array.from({ length: count }, (_, index) => ({
						at: start + index * step,
						load: index,
					}))}
					series={[{ xKey: 'at', yKey: 'load', yName: 'Load' }]}
					width={380}
					axes={{ x: { type: 'time' } }}
				/>
			</LocaleProvider>,
		)

		const labels = [...getSlot(container, 'chart-axis-x').querySelectorAll('text')].map(
			(text) => text.textContent ?? '',
		)

		expect(labels.length).toBeGreaterThan(1)

		for (const text of labels) expect(text).toMatch(label)
	})

	it('reads the tooltip and table categories as formatted dates', () => {
		const table = bySlot(line('time').container, 'chart-table')?.textContent ?? ''

		// Medium locale date, not the raw ISO key.
		expect(table).toContain('2026')

		expect(table).not.toContain('2026-01-01')
	})

	it('reads each row of a one-day span apart in the table', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Visits by minute"
				data={MINUTES}
				series={[{ xKey: 'at', yKey: 'visits', yName: 'Visits' }]}
				width={600}
				axes={{ x: { type: 'time' } }}
			/>,
		)

		const headers = [...(bySlot(container, 'chart-table')?.querySelectorAll('th') ?? [])].map(
			(cell) => cell.textContent,
		)

		// Every row falls on 1 June, so a date alone would read the same twelve times.
		expect(headers).toContain('Jun 1, 2026, 10:01 AM')

		expect(headers).toContain('Jun 1, 2026, 10:45 AM')
	})

	it("leaves the axis categorical by default, normalizing the date keys to the locale's form", () => {
		const category = bySlot(line().container, 'chart-axis-x')?.textContent ?? ''

		// Per-row date labels, normalized but not replaced by calendar month ticks.
		expect(category).toContain('01/01')

		expect(category).not.toContain('2026-01-01')
	})

	it('takes the field order from <LocaleProvider>, not the runtime locale', () => {
		// The 10th of June: the one date whose two numeric orders read differently,
		// so the assertion cannot pass on the runtime locale by accident. `LANG` is
		// pinned to `en-US` by the test scripts, which is the day-second order.
		const gb = bySlot(localized('en-GB').container, 'chart-axis-x')?.textContent ?? ''

		const us = bySlot(localized('en-US').container, 'chart-axis-x')?.textContent ?? ''

		expect(gb).toContain('10/06')

		expect(gb).not.toContain('06/10')

		expect(us).toContain('06/10')

		expect(us).not.toContain('10/06')
	})

	it('reads the instants in the zone of <LocaleProvider>, not the runtime zone', () => {
		// 20:00 and 21:00 UTC on 31 January are 05:00 and 06:00 on 1 February in
		// Tokyo. The suite runs in UTC, so the runtime zone reads 31 January.
		const { container } = renderUI(
			<LocaleProvider locale="en-US" timeZone="Asia/Tokyo">
				<LineChart
					aria-label="Visits by hour"
					data={[
						{ at: Date.UTC(2026, 0, 31, 20), visits: 100 },
						{ at: Date.UTC(2026, 0, 31, 21), visits: 120 },
					]}
					series={[{ xKey: 'at', yKey: 'visits', yName: 'Visits' }]}
					width={600}
					axes={{ x: { type: 'time' } }}
				/>
			</LocaleProvider>,
		)

		const headers = [...(bySlot(container, 'chart-table')?.querySelectorAll('th') ?? [])].map(
			(cell) => cell.textContent,
		)

		expect(headers).toContainEqual(expect.stringMatching(/^Feb 1, 2026, 5:00\sAM$/))

		expect(bySlot(container, 'chart-axis-x')?.textContent).toMatch(/5:00\sAM/)
	})
})

describe('chart time axis · row places', () => {
	/** The x of each point marker of a line chart over `days`, one row for each. */
	function markers(days: string[], type: 'category' | 'time' = 'time') {
		const { container } = renderUI(
			<LineChart
				aria-label="Visits by day"
				data={days.map((day, index) => ({ day, visits: 100 + index }))}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
				width={600}
				axes={{ x: { type } }}
				points
			/>,
		)

		return markerXs(container)
	}

	function markerXs(container: HTMLElement) {
		return allBySlot(container, 'chart-point').map((point) => Number(point.getAttribute('cx')))
	}

	const UNEVEN = ['2026-01-01', '2026-01-02', '2026-01-11']

	it('places each row of a line at its date', () => {
		const [first = 0, second = 0, last = 0] = markers(UNEVEN)

		// One day of the ten between the first row and the last.
		expect((second - first) / (last - first)).toBeCloseTo(0.1, 2)
	})

	it('keeps the ends and the even spacing of rows at one interval', () => {
		const daily = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04']

		expect(markers(daily)).toEqual(markers(daily, 'category'))
	})

	it('keeps rows that run from the newest to the oldest in that direction', () => {
		const [first = 0, second = 0, last = 0] = markers(UNEVEN.toReversed())

		expect(first).toBeLessThan(last)

		expect((second - first) / (last - first)).toBeCloseTo(0.9, 2)
	})

	it('spaces the rows of a chart with bars evenly, also when a line becomes the bars', () => {
		const data = UNEVEN.map((day, index) => ({ day, visits: 100 + index, goal: 90 }))

		const combo = (goal: 'bar' | 'line') => (
			<ComboChart
				aria-label="Visits by day"
				data={data}
				series={[
					{ type: 'line', xKey: 'day', yKey: 'visits' },
					{ type: goal, xKey: 'day', yKey: 'goal' },
				]}
				width={600}
				axes={{ x: { type: 'time' } }}
				points
			/>
		)

		const { container, rerender } = renderUI(combo('line'))

		// The first three markers are the points of the visits.
		const share = () => {
			const [first = 0, second = 0, last = 0] = markerXs(container)

			return (second - first) / (last - first)
		}

		expect(share()).toBeCloseTo(0.1, 2)

		rerender(combo('bar'))

		expect(share()).toBeCloseTo(0.5, 2)
	})
})
