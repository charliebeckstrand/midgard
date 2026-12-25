// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { planDrag, stackPreview } from '../../modules/dashboard/engine/dashboard-drag'
import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import type { DashboardSelection } from '../../modules/dashboard/engine/dashboard-scope'
import type { DashboardState, DashboardStore } from '../../modules/dashboard/engine/dashboard-store'
import { createDashboardStore } from '../../modules/dashboard/engine/dashboard-store'

const initial = (patch: Partial<DashboardState> = {}): DashboardState => ({
	columns: 24,
	gap: 8,
	editing: true,
	layout: [
		{ id: 'a', x: 0, y: 0, w: 8, h: 10 },
		{ id: 'b', x: 8, y: 0, w: 8, h: 10 },
		{ id: 'c', x: 0, y: 10, w: 8, h: 10 },
	],
	demands: new Map([
		['a', {}],
		['b', {}],
		['c', {}],
	]),
	declared: new Map(),
	width: 0,
	gesture: null,
	filter: undefined,
	selections: [],
	...patch,
})

/** Whether each number of `cell` is finite. */
const finite = (cell: DashboardCell) => [cell.x, cell.y, cell.w, cell.h].every(Number.isFinite)

describe('createDashboardStore', () => {
	it('returns the same view for the same state', () => {
		const store = createDashboardStore(initial())

		expect(store.getView()).toBe(store.getView())
	})

	it('keeps each unmoved cell object across a preview', () => {
		const store = createDashboardStore(initial())

		const before = store.getView()

		const snapshot = [...before.cells.values()]

		const preview = planDrag(snapshot, 'c', 24, new Map())(16, 0)

		store.setState({
			gesture: {
				kind: 'drag',
				id: 'c',
				snapshot,
				preview: preview?.cells ?? null,
				change: preview?.kind ?? null,
				partner: null,
				width: 0,
				pitch: 40,
				inline: 1,
			},
		})

		const after = store.getView()

		expect(after.cells.get('a')).toBe(before.cells.get('a'))

		expect(after.cells.get('b')).toBe(before.cells.get('b'))

		// The dragged tile stays on its start cell; the placeholder shows the landing.
		expect(after.cells.get('c')).toBe(before.cells.get('c'))

		expect(after.placeholder).toMatchObject({ id: 'c', x: 16, y: 0 })

		expect(after.travel).toEqual({ maxX: 16, maxY: 10 })
	})

	it('keeps cell objects when a new layout array holds the same geometry', () => {
		const store = createDashboardStore(initial())

		const before = store.getView()

		store.setState({ layout: initial().layout.map((item) => ({ ...item })) })

		expect(store.getView().cells.get('a')).toBe(before.cells.get('a'))
	})

	it('keeps edit mode live while the projection is live', () => {
		const store = createDashboardStore(
			initial({ demands: new Map([['a', { minWidth: 600 }]]), width: 400 }),
		)

		expect(store.getView()).toMatchObject({ projected: true, editable: true })
	})

	it('holds the projection on screen until the width passes the threshold by 24 px', () => {
		// With no gutter, tile a at 8 of 24 columns starves under 600 px.
		const store = createDashboardStore(
			initial({ gap: 0, demands: new Map([['a', { minWidth: 200 }]]), width: 600 }),
		)

		expect(store.getView().projected).toBe(false)

		store.setState({ width: 599 })

		expect(store.getView().projected).toBe(true)

		store.setState({ width: 623 })

		expect(store.getView().projected).toBe(true)

		store.setState({ width: 624 })

		expect(store.getView().projected).toBe(false)

		// The hold applies only to a projection on screen, so the saved layout stays at 623 px.
		store.setState({ width: 623 })

		expect(store.getView().projected).toBe(false)
	})

	it.for<{
		name: string
		demands: DashboardState['demands']
		change: (store: DashboardStore) => void
	}>([
		{
			name: 'drops the hold when the starved tile leaves at the same width',
			// With no gutter, tile a at 8 of 24 columns starves under 600 px, and tile b under 570 px.
			demands: new Map([
				['a', { minWidth: 200 }],
				['b', { minWidth: 190 }],
				['c', {}],
			]),
			// Tile b fits at 580 px and starves at the held width of 556 px.
			change: (store) => store.unregister('a'),
		},
		{
			name: 'drops the hold when the minWidth of the starved tile drops so that it fits',
			demands: new Map([['a', { minWidth: 200 }]]),
			// A floor of 190 px fits at 580 px and starves at the held width of 556 px.
			change: (store) => store.register('a', { minWidth: 190 }),
		},
	])('$name', ({ demands, change }) => {
		const store = createDashboardStore(initial({ gap: 0, demands, width: 580 }))

		expect(store.getView().projected).toBe(true)

		change(store)

		expect(store.getView().projected).toBe(false)

		expect(createDashboardStore(store.getState()).getView().projected).toBe(false)
	})

	it.for<{ name: string; patch: (store: DashboardStore) => Partial<DashboardState> }>([
		{
			name: 'keeps the hold through a change of the selections',
			patch: () => ({ selections: [{ source: 'b', field: 'region', values: ['North'] }] }),
		},
		{
			name: 'keeps the hold through a new layout array that holds the same geometry',
			// A controlled app can render an equal layout in a new array on each render.
			patch: (store) => ({ layout: [...store.getState().layout] }),
		},
	])('$name', ({ patch }) => {
		const store = createDashboardStore(
			initial({ gap: 0, demands: new Map([['a', { minWidth: 200 }]]), width: 590 }),
		)

		store.setState({ width: 610 })

		expect(store.getView().projected).toBe(true)

		store.setState(patch(store))

		expect(store.getView().projected).toBe(true)
	})

	it('holds the start width through a gesture', () => {
		const store = createDashboardStore(
			initial({ demands: new Map([['a', { minWidth: 300 }]]), width: 1200 }),
		)

		const snapshot = [...store.getView().cells.values()]

		store.setState({
			gesture: {
				kind: 'resize',
				id: 'a',
				snapshot,
				preview: null,
				change: null,
				partner: null,
				width: 1200,
				pitch: 50,
				inline: 1,
			},
		})

		store.setState({ width: 300 })

		expect(store.getView().projected).toBe(false)

		store.setState({ gesture: null })

		expect(store.getView().projected).toBe(true)
	})

	it('paints the re-pack of the preview of a drag in the projection', () => {
		// Each tile starves at 400 px, so the board stacks a, b, c.
		const store = createDashboardStore(
			initial({
				demands: new Map([
					['a', { minWidth: 300 }],
					['b', { minWidth: 300 }],
					['c', { minWidth: 300 }],
				]),
				width: 400,
			}),
		)

		const snapshot = [...store.getView().canonical]

		const gesture = {
			kind: 'drag' as const,
			id: 'c',
			snapshot,
			preview: null,
			change: null,
			partner: null,
			width: 400,
			pitch: 400 / 24,
			inline: 1 as const,
		}

		store.setState({ gesture })

		// At the start, the dragged tile paints its own shelf.
		expect(store.getView().cells.get('c')).toMatchObject({ x: 0, y: 2, w: 24 })

		store.setState({
			gesture: {
				...gesture,
				preview: stackPreview(snapshot, 'c', 0, 24, new Map()),
				change: 'move',
			},
		})

		const view = store.getView()

		// The dragged tile takes its landing shelf, and the placeholder marks it.
		expect(['c', 'a', 'b'].map((id) => view.cells.get(id)?.y)).toEqual([0, 1, 2])

		expect(view.placeholder).toMatchObject({ id: 'c', y: 0, w: 24 })

		expect(view).toMatchObject({ projected: true, editable: true })
	})

	it('reads a ratio that is not a finite number above 0 as no ratio', () => {
		for (const ratio of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
			const store = createDashboardStore(initial())

			store.register('a', { ratio })

			// Tile a keeps its saved height, so no tile goes to an infinite row.
			expect(store.getView().cells.get('a')).toMatchObject({ y: 0, h: 10 })

			expect([...store.getView().cells.values()].every(finite)).toBe(true)
		}
	})

	it('reads a minWidth that is not a finite number of 0 or more as no floor', () => {
		for (const minWidth of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
			// Tile b starves at 400 px, so the projection runs and reads the floor of a.
			const store = createDashboardStore(initial({ width: 400 }))

			store.register('a', { minWidth })

			store.register('b', { minWidth: 600 })

			expect(store.getState().demands.get('a')?.minWidth).toBeUndefined()

			expect(store.getView().projected).toBe(true)

			expect([...store.getView().cells.values()].every(finite)).toBe(true)
		}
	})

	it('reads a span axis that is not a finite number as absent', () => {
		for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
			const store = createDashboardStore(initial())

			// Tile d has no saved entry, so its spans place it.
			store.register('d', {
				defaultSize: { w: bad, h: bad },
				minSize: { w: bad },
				maxSize: { h: bad },
			})

			const demands = store.getState().demands.get('d')

			expect(demands?.defaultSize).toEqual({ w: 8 })

			expect(demands?.minSize).toBeUndefined()

			expect(demands?.maxSize).toBeUndefined()

			expect(store.getView().canonical.find((cell) => cell.id === 'd')).toMatchObject({ w: 8 })

			expect(store.getView().canonical.every(finite)).toBe(true)
		}
	})

	it('keeps the demands object of a registration with only usable values', () => {
		const store = createDashboardStore(initial())

		const demands = {
			ratio: 16 / 9,
			minWidth: 0,
			defaultSize: { w: 6, h: 4 },
			minSize: { w: 2 },
			maxSize: { h: 20 },
		}

		store.register('d', demands)

		expect(store.getState().demands.get('d')).toBe(demands)
	})

	it('reads the first entry of a repeated id before a tile registers, as the board resolves it', () => {
		// No tile registers on the server, so the entries and the order paint the server markup.
		const store = createDashboardStore(
			initial({
				demands: new Map(),
				layout: [
					{ id: 'a', x: 0, y: 0, w: 8, h: 10 },
					{ id: 'b', x: 8, y: 0, w: 8, h: 10 },
					{ id: 'a', x: 16, y: 20, w: 8, h: 10 },
				],
			}),
		)

		expect(store.getView().entries.get('a')).toMatchObject({ x: 0, y: 0 })

		expect(store.getView().order).toEqual(['a', 'b'])
	})

	it('places a clamped entry that covers another entry on a new row before a tile registers', () => {
		// Tiles a and b have no h, as a tile with a fixed ratio saves them.
		const layout = [
			{ id: 'a', x: 0, y: 0, w: 8 },
			{ id: 'b', x: 16, y: 0, w: 8 },
			{ id: 'c', x: 0, y: 18, w: 12, h: 10 },
		]

		// At 12 columns, the clamp puts b on a. No tile registers on the server.
		const store = createDashboardStore(initial({ columns: 12, demands: new Map(), layout }))

		const { entries, order } = store.getView()

		expect(entries.get('a')).toBe(layout[0])

		// No ratio is known yet, so a holds the default height of 18 rows. Entry b keeps no h.
		expect(entries.get('b')).toStrictEqual({ id: 'b', x: 0, y: 28, w: 8 })

		expect(order).toEqual(['a', 'c', 'b'])
	})

	it('applies the selection of a tile with an entry until a tile registers, then of a registered tile', () => {
		const selections: DashboardSelection[] = [
			{ source: 'a', field: 'region', values: ['North'] },
			{ source: 'gone', field: 'region', values: ['West'] },
			{ source: '', field: 'product', values: ['Tea'] },
		]

		const store = createDashboardStore(initial({ demands: new Map(), selections }))

		// No tile registers on the server, so the saved entries stand for the tiles.
		expect(store.getView().selections).toEqual([selections[0], selections[2]])

		store.register('a', {})

		store.register('b', {})

		store.unregister('a')

		expect(store.getView().selections).toEqual([selections[2]])

		store.unregister('b')

		// No tile is left, so only the selection of the board applies.
		expect(store.getView().selections).toEqual([selections[2]])

		// A hydration render reads the view that the server rendered.
		expect(store.getInitialView().selections).toEqual([selections[0], selections[2]])

		expect(store.getInitialState()).toMatchObject({ selections, demands: new Map() })
	})

	it('applies the selection of a declared tile with no entry until a tile registers', () => {
		const selections: DashboardSelection[] = [
			{ source: 'new', field: 'region', values: ['North'] },
			{ source: 'gone', field: 'region', values: ['West'] },
		]

		const store = createDashboardStore(
			initial({ demands: new Map(), declared: new Map([['new', {}]]), selections }),
		)

		// The children of the board declare the tile, so the server counts it with no saved entry.
		expect(store.getView().selections).toEqual([selections[0]])

		store.register('a', {})

		// The registered tiles take over, so a declared tile that has not registered stops counting.
		expect(store.getView().selections).toEqual([])

		expect(store.getInitialView().selections).toEqual([selections[0]])
	})

	it('registers and unregisters demands, and notifies each change', () => {
		const store = createDashboardStore(initial({ demands: new Map() }))

		const listener = vi.fn()

		store.subscribe(listener)

		store.register('a', { ratio: 16 / 9 })

		expect(store.getView().cells.get('a')).toMatchObject({ w: 8, h: 18 })

		store.unregister('a')

		expect(store.getView().cells.has('a')).toBe(false)

		expect(listener).toHaveBeenCalledTimes(2)
	})

	it('notifies no listener while closed, and catches up once when it opens', () => {
		const store = createDashboardStore(initial())

		const listener = vi.fn()

		store.subscribe(listener)

		store.close()

		store.unregister('a')

		store.unregister('b')

		expect(listener).not.toHaveBeenCalled()

		// A read of a closed store still sees the current state.
		expect([...store.getView().cells.keys()]).toEqual(['c'])

		store.open()

		expect(listener).toHaveBeenCalledOnce()

		expect([...store.getView().cells.keys()]).toEqual(['c'])
	})
})
