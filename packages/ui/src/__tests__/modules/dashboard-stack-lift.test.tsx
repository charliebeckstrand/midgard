import { act } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { DashboardLayoutItem, DashboardTileProps } from '../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import { readingOrder } from '../../modules/dashboard/engine/dashboard-layout'
import { expectAnnouncement, fireEvent, renderUI, screen } from '../helpers'
import { stubCanvasWidth } from '../helpers/dashboard-board'

/**
 * A keyboard lift in the re-pack of a phone. The tile goes through the reading
 * order of the saved layout, and each step changes only the row that the tile
 * leaves and the row that it lands in.
 */

stubCanvasWidth(390)

/** The board of the "query" page of the docs: three small tiles, two charts, a trend, and a table. */
const LAYOUT: DashboardLayoutItem[] = [
	{ id: 'a', x: 0, y: 0, w: 8, h: 20 },
	{ id: 'b', x: 8, y: 0, w: 8, h: 20 },
	{ id: 'c', x: 16, y: 0, w: 8, h: 20 },
	{ id: 'regions', x: 0, y: 20, w: 12 },
	{ id: 'mix', x: 12, y: 20, w: 12 },
	{ id: 'trend', x: 0, y: 47, w: 24, h: 40 },
	{ id: 'orders', x: 0, y: 87, w: 24, h: 44 },
]

/** The props of each tile of {@link LAYOUT}, with the widths of the docs. */
const TILES: Record<string, Pick<DashboardTileProps, 'minWidth' | 'ratio'>> = {
	a: { minWidth: 260 },
	b: { minWidth: 260 },
	c: { minWidth: 260 },
	regions: { ratio: 16 / 9 },
	mix: { ratio: 16 / 9 },
	trend: {},
	orders: { minWidth: 480 },
}

/** Renders a board with a tile for each entry, and lifts Orders. */
function liftOrders(initial = LAYOUT, tiles = TILES) {
	const board = {
		layout: initial,
		saves: 0,
		change: (_next: (prev: DashboardLayoutItem[]) => DashboardLayoutItem[]) => {},
	}

	function Board() {
		const [value, setValue] = useState(initial)

		board.layout = value

		board.change = setValue

		const save = (next: DashboardLayoutItem[]) => {
			board.saves++

			setValue(next)
		}

		return (
			<Dashboard aria-label="Sales" editing layout={{ value, onValueChange: save }}>
				{value.map(({ id }) => (
					<DashboardTile key={id} id={id} title={id} {...tiles[id]} />
				))}
			</Dashboard>
		)
	}

	renderUI(<Board />)

	const grip = screen.getByRole('button', { name: 'Move orders' })

	act(() => grip.focus())

	const press = (key: string, times = 1) => {
		for (let index = 0; index < times; index++) fireEvent.keyDown(grip, { key })
	}

	press(' ')

	return { board, press }
}

/** The rows of a layout, from the top. Each tile gives its id and its column span. */
function rows(layout: readonly DashboardLayoutItem[]): string[] {
	const tops = [...new Set(layout.map(({ y }) => y))].sort((a, b) => a - b)

	return tops.map((top) =>
		layout
			.filter(({ y }) => y === top)
			.sort((a, b) => a.x - b.x)
			.map(({ id, w }) => `${id} ${w}`)
			.join(', '),
	)
}

const SMALL = 'a 8, b 8, c 8'

const CHARTS = 'regions 12, mix 12'

describe('a keyboard lift in the re-pack', () => {
	// The two charts and Orders need 10 and 15 columns, so Orders cannot share a row with a chart.
	it.each([
		[1, [SMALL, CHARTS, 'orders 24', 'trend 24']],
		[2, [SMALL, 'regions 24', 'orders 24', 'mix 24', 'trend 24']],
		[3, [SMALL, 'orders 24', CHARTS, 'trend 24']],
		[4, ['a 12, b 12', 'orders 16, c 8', CHARTS, 'trend 24']],
		[5, ['a 8, orders 16', 'b 12, c 12', CHARTS, 'trend 24']],
		[6, ['orders 24', SMALL, CHARTS, 'trend 24']],
		[7, ['orders 24', SMALL, CHARTS, 'trend 24']],
	])('keeps each row that the tile only passes, after %i steps', (steps, expected) => {
		const { board, press } = liftOrders()

		press('ArrowUp', steps)

		press(' ')

		expect(rows(board.layout)).toEqual(expected)
	})

	it.each([1, 2, 3, 4, 5, 6])('gives the start layout after %i steps there and back', (steps) => {
		const { board, press } = liftOrders()

		press('ArrowUp', steps)

		press('ArrowDown', steps)

		press(' ')

		expect(board.layout).toEqual(LAYOUT)
	})

	it('starts a step from the layout of now after a change from outside', () => {
		const { board, press } = liftOrders()

		press('ArrowUp')

		act(() =>
			board.change((prev) => prev.map((item) => (item.id === 'a' ? { ...item, h: 30 } : item))),
		)

		press('ArrowDown')

		expect(board.layout.find(({ id }) => id === 'a')?.h).toBe(30)
	})

	it('starts a step from the layout of now after a tile goes away', () => {
		const { board, press } = liftOrders()

		press('ArrowUp', 3)

		act(() => board.change((prev) => prev.filter(({ id }) => id !== 'a')))

		press('ArrowDown')

		// Orders goes one place on from its place of now, which is between the charts.
		expect(readingOrder(board.layout)).toEqual(['b', 'c', 'regions', 'orders', 'mix', 'trend'])
	})

	it('keeps the order of a lift when a step ends the re-pack', async () => {
		// The "Operations" template of the docs. The first step makes each tile as wide as the board.
		const operations = [
			{ id: 'units', x: 0, y: 0, w: 12, h: 27 },
			{ id: 'bars', x: 12, y: 0, w: 12 },
			{ id: 'orders', x: 0, y: 27, w: 24, h: 44 },
		]

		const { board, press } = liftOrders(operations, {
			units: { minWidth: 260 },
			bars: { ratio: 16 / 9 },
			orders: { minWidth: 480 },
		})

		press('ArrowUp')

		expect(rows(board.layout)).toEqual(['units 24', 'orders 24', 'bars 24'])

		press('ArrowUp')

		expect(rows(board.layout)).toEqual(['orders 24', 'units 12, bars 12'])

		press('ArrowDown', 2)

		expect(board.layout).toEqual(operations)

		press('ArrowUp')

		press('Escape')

		expect(board.layout).toEqual(operations)

		await expectAnnouncement(/position 3 of 3/, 'assertive')
	})

	it('saves nothing for a step that a static tile stops, and goes on from there', async () => {
		const { board, press } = liftOrders(
			[
				{ id: 'fixed', x: 0, y: 0, w: 24, h: 8, static: true },
				{ id: 'b', x: 0, y: 8, w: 12, h: 20 },
				{ id: 'd', x: 12, y: 8, w: 12, h: 20 },
				{ id: 'orders', x: 0, y: 28, w: 24, h: 20 },
			],
			{},
		)

		press('ArrowUp', 2)

		await expectAnnouncement(/position 2 of 4/)

		const { saves } = board

		press('ArrowUp')

		expect(board.saves).toBe(saves)

		// The next step down gives its own place, and the stopped step gave none.
		press('ArrowDown')

		await expectAnnouncement(/position 3 of 4/)
	})

	it('saves nothing for a step past the first place', () => {
		const { board, press } = liftOrders()

		press('ArrowUp', 6)

		const { saves } = board

		press('ArrowUp')

		expect(board.saves).toBe(saves)
	})

	it('reads the widths of the start layout after a step that widens the narrow tiles', () => {
		const { board, press } = liftOrders(
			[
				{ id: 'a', x: 0, y: 0, w: 6, h: 20 },
				{ id: 'b', x: 6, y: 0, w: 9, h: 20 },
				{ id: 'c', x: 15, y: 0, w: 9, h: 20 },
				{ id: 'orders', x: 0, y: 20, w: 24, h: 44 },
			],
			{
				a: { minWidth: 260 },
				b: { minWidth: 390 },
				c: { minWidth: 390 },
				orders: { minWidth: 750 },
			},
		)

		press('ArrowUp')

		expect(rows(board.layout)).toEqual(['a 10, b 14', 'orders 24', 'c 24'])

		press('ArrowUp')

		// Orders needs 17 columns on the narrowest canvas that shows the start layout.
		expect(rows(board.layout)).toEqual(['a 6, orders 18', 'b 12, c 12'])
	})
})
