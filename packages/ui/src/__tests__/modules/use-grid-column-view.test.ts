import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { useGridColumnView } from '../../modules/grid/use-grid-column-view'

type Row = { name: string; age: number; status: string }

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', cell: (row) => row.name },
	{ id: 'age', title: 'Age', cell: (row) => row.age },
	{ id: 'status', title: 'Status', cell: (row) => row.status },
]

// The grid's root, read for the direction of a pin narration: no root reads as LTR.
const wrapperRef = { current: null }

describe('useGridColumnView', () => {
	it('defaults columnOrder to the column ids in declaration order', () => {
		const { result } = renderHook(() =>
			useGridColumnView<Row>({ wrapperRef, columns, columnManagerConfig: undefined }),
		)

		expect(result.current.columnOrder).toEqual(['name', 'age', 'status'])
	})

	it('exposes empty hidden set by default', () => {
		const { result } = renderHook(() =>
			useGridColumnView<Row>({ wrapperRef, columns, columnManagerConfig: undefined }),
		)

		expect(result.current.hiddenColumns.size).toBe(0)
	})

	it('honors a controlled order from columnOrderConfig.value', () => {
		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns,
				columnOrderConfig: { value: ['age', 'name', 'status'] },
				columnManagerConfig: undefined,
			}),
		)

		expect(result.current.columnOrder).toEqual(['age', 'name', 'status'])
	})

	it('uses columnOrderConfig.defaultValue when no controlled order is supplied', () => {
		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns,
				columnOrderConfig: { defaultValue: ['status', 'name', 'age'] },
				columnManagerConfig: undefined,
			}),
		)

		expect(result.current.columnOrder).toEqual(['status', 'name', 'age'])
	})

	it('marks a hidden column false in the columnVisibility map', () => {
		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns,
				columnManagerConfig: { defaultHidden: new Set(['age']) },
			}),
		)

		// Only hidden columns appear (false); the rest default to visible (absent).
		expect(result.current.columnVisibility).toEqual({ age: false })
	})

	it('fires onHiddenChange when setHiddenColumns is called', () => {
		const onHiddenChange = vi.fn()

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns,
				columnManagerConfig: { onHiddenChange, defaultHidden: new Set() },
			}),
		)

		act(() => {
			result.current.setHiddenColumns(new Set(['age']))
		})

		expect(onHiddenChange).toHaveBeenCalledWith(new Set(['age']))
	})

	it('fires columnOrderConfig.onValueChange when setColumnOrder is called', () => {
		const onValueChange = vi.fn()

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns,
				columnOrderConfig: { onValueChange },
				columnManagerConfig: undefined,
			}),
		)

		act(() => {
			result.current.setColumnOrder(['status', 'age', 'name'])
		})

		expect(onValueChange).toHaveBeenCalledWith(['status', 'age', 'name'])
	})

	it('reorderColumns splices the reordered visible data columns into the full order', () => {
		const onValueChange = vi.fn()

		const cols: GridColumn<Row>[] = [
			{ id: 'select', selectable: true },
			{ id: 'name', title: 'Name', cell: (row) => row.name },
			{ id: 'age', title: 'Age', cell: (row) => row.age },
			{ id: 'status', title: 'Status', cell: (row) => row.status },
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns: cols,
				columnOrderConfig: { onValueChange },
				columnManagerConfig: undefined,
			}),
		)

		// Drag swaps the first and last visible data columns ("name" and
		// "status"); the selection column holds its slot.
		act(() => {
			result.current.reorderColumns(['status', 'age', 'name'])
		})

		expect(onValueChange).toHaveBeenCalledWith(['select', 'status', 'age', 'name'])
	})

	it('reorderColumns writes a drag inside a group into the group', () => {
		const onValueChange = vi.fn()

		const setGroups = vi.fn()

		const cols: GridColumn<Row>[] = [
			{ id: 'a', title: 'A' },
			{ id: 'b', title: 'B' },
			{ id: 'c', title: 'C' },
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns: cols,
				columnOrderConfig: { onValueChange },
				columnManagerConfig: undefined,
				groups: [{ id: 'g', columns: ['b', 'c'] }],
				setGroups,
			}),
		)

		expect(result.current.columnOrder).toEqual(['b', 'c', 'a'])

		act(() => {
			result.current.reorderColumns(['c', 'b', 'a'])
		})

		// The group takes the new order, so the drop holds in the grouped order.
		expect(setGroups).toHaveBeenCalledWith([{ id: 'g', columns: ['c', 'b'] }])

		expect(onValueChange).toHaveBeenCalledWith(['c', 'b', 'a'])
	})

	it('reorderColumns moves a collapsed group as a block with its hidden member', () => {
		const onValueChange = vi.fn()

		const setGroups = vi.fn()

		const cols: GridColumn<Row>[] = [
			{ id: 'a', title: 'A' },
			{ id: 'b', title: 'B' },
			{ id: 'c', title: 'C' },
			{ id: 'd', title: 'D' },
		]

		const groups = [
			{ id: 'g', columns: ['b', 'c'] },
			{ id: 'h', columns: ['d'] },
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns: cols,
				columnOrderConfig: { onValueChange },
				columnManagerConfig: undefined,
				groups,
				setGroups,
				// The group is collapsed, so its second member is hidden and has no handle.
				collapsed: new Set(['g']),
			}),
		)

		expect(result.current.columnOrder).toEqual(['b', 'c', 'd', 'a'])

		// The anchor of `g` lands after `d`: the drag permutes the visible columns only.
		act(() => {
			result.current.reorderColumns(['d', 'b', 'a'])
		})

		expect(setGroups).toHaveBeenCalledWith([groups[1], groups[0]])

		expect(onValueChange).toHaveBeenCalledWith(['d', 'b', 'c', 'a'])
	})

	it('keeps selectable, actions, and pinned columns out of the hidden map even when listed as hidden', () => {
		const cols: GridColumn<Row>[] = [
			{ id: 'select', selectable: true },
			{ id: 'name', title: 'Name', cell: (row) => row.name },
			{ id: 'pinned-status', title: 'Status', cell: (row) => row.status, pinned: true },
			{
				id: 'actions',
				actions: (row) => row.name,
			},
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns: cols,
				columnManagerConfig: {
					defaultHidden: new Set(['select', 'name', 'pinned-status', 'actions']),
				},
			}),
		)

		// Only the hideable data column ('name') is marked hidden; selection,
		// actions, and pinned columns always stay visible (absent from the map).
		expect(result.current.columnVisibility).toEqual({ name: false })
	})

	it('keeps a hideable=false column out of the hidden map when the hidden set names it', () => {
		const cols: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, hideable: false },
			{ id: 'age', title: 'Age', cell: (row) => row.age },
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns: cols,
				columnManagerConfig: { defaultHidden: new Set(['name', 'age']) },
			}),
		)

		// The flag wins over the hidden set, so the column always shows.
		expect(result.current.columnVisibility).toEqual({ age: false })
	})

	it('anchors a collapsed group at a hideable=false member that the hidden set names', () => {
		const cols: GridColumn<Row>[] = [
			{ id: 'a', title: 'A', hideable: false },
			{ id: 'b', title: 'B' },
			{ id: 'c', title: 'C' },
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns: cols,
				columnManagerConfig: { defaultHidden: new Set(['a']) },
				groups: [{ id: 'g', columns: ['a', 'b', 'c'], collapsible: true }],
				setGroups: vi.fn(),
				collapsed: new Set(['g']),
			}),
		)

		// `a` shows, so it is the anchor, and the collapse hides each other member.
		expect(result.current.columnVisibility).toEqual({ b: false, c: false })
	})

	it('excludes selectable and actions columns from managerItems', () => {
		const cols: GridColumn<Row>[] = [
			{ id: 'select', selectable: true },
			{ id: 'name', title: 'Name', cell: (row) => row.name },
			{
				id: 'actions',
				actions: (row) => row.name,
			},
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({ wrapperRef, columns: cols, columnManagerConfig: {} }),
		)

		const ids = result.current.managerItems.map((m) => m.id)

		expect(ids).toEqual(['name'])
	})

	it('defaults managerItems title to the id when no title is set', () => {
		const cols: GridColumn<Row>[] = [{ id: 'name', cell: (row) => row.name }]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({ wrapperRef, columns: cols, columnManagerConfig: {} }),
		)

		expect(result.current.managerItems[0]?.title).toBe('name')
	})

	it('propagates the pin side, lock side, and hideable=false metadata onto managerItems', () => {
		const cols: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: true },
			{ id: 'age', title: 'Age', cell: (row) => row.age, hideable: false },
			{ id: 'status', title: 'Status', cell: (row) => row.status, locked: 'right' },
		]

		const { result } = renderHook(() =>
			useGridColumnView<Row>({ wrapperRef, columns: cols, columnManagerConfig: {} }),
		)

		const items = result.current.managerItems

		const byId = Object.fromEntries(items.map((m) => [m.id, m]))

		// `pinned: true` normalizes to the 'left' side; an unpinned column omits it.
		expect(byId.name?.pinned).toBe('left')

		expect(byId.name?.locked).toBeUndefined()

		expect(byId.age?.hideable).toBe(false)

		// A locked column carries its lock side and no movable pin side.
		expect(byId.status?.locked).toBe('right')

		expect(byId.status?.pinned).toBeUndefined()

		expect(byId.status?.hideable).toBeUndefined()
	})

	it('keeps a locked column out of the hidden map and holds it in place on reorder', () => {
		const cols: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, locked: 'left' },
			{ id: 'age', title: 'Age', cell: (row) => row.age },
			{ id: 'status', title: 'Status', cell: (row) => row.status },
		]

		const onValueChange = vi.fn()

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns: cols,
				columnOrderConfig: { onValueChange },
				// The locked column is listed as hidden but always shows: it's excluded
				// from the visibility map, like a pinned column.
				columnManagerConfig: { defaultHidden: new Set(['name']) },
			}),
		)

		expect(result.current.columnVisibility).toEqual({})

		// A reorder of the scrolling columns holds the locked column in its slot.
		act(() => {
			result.current.reorderColumns(['status', 'age'])
		})

		expect(onValueChange).toHaveBeenCalledWith(['name', 'status', 'age'])
	})

	it('reflects a controlled hidden set even when defaultHidden is also supplied', () => {
		const hidden = new Set<string | number>(['name'])

		const { result } = renderHook(() =>
			useGridColumnView<Row>({
				wrapperRef,
				columns,
				columnManagerConfig: { hidden, defaultHidden: new Set(['age']) },
			}),
		)

		// Controlled `hidden` wins; only "name" is hidden.
		expect(result.current.hiddenColumns.has('name')).toBe(true)

		expect(result.current.hiddenColumns.has('age')).toBe(false)

		expect(result.current.columnVisibility).toEqual({ name: false })
	})
})
