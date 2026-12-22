import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { useGridReorder } from '../../modules/grid/use-grid-reorder'
import { useGridRowReorder } from '../../modules/grid/use-grid-row-reorder'
import { useSortableList } from '../../primitives/sortable/use-sortable-list'

/**
 * The reorder lifecycle callbacks (`onReorderStart` / `onReorderEnd`) map the
 * dragged sortable item back to its grid domain id (a column id for the header
 * reorder, a row key for the row reorder) before handing it to the consumer.
 * The drag mechanics themselves ride `useSortableList` (covered by its own
 * tests), which the drag and drop module of the grid calls with the options of
 * each hook. Here we pin that id-mapping layer, driving the drag through the
 * `dndContextProps` handlers the same way.
 */
describe('Grid column reorder lifecycle', () => {
	type Row = { name: string; age: number }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'age', title: 'Age', cell: (row) => row.age },
	]

	it('forwards the dragged column id to onReorderStart and onReorderEnd', () => {
		const onReorderStart = vi.fn()

		const onReorderEnd = vi.fn()

		const { result } = renderHook(() =>
			useSortableList(
				useGridReorder<Row>({
					reorder: true,
					visibleColumns: columns,
					reorderColumns: vi.fn(),
					settledColumnOrder: (ids) => ids,
					onReorderStart,
					onReorderEnd,
				}).sortable,
			),
		)

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'name' } } as DragStartEvent)
		})

		act(() => {
			result.current.dndContextProps.onDragEnd({
				active: { id: 'name' },
				over: { id: 'age' },
			} as DragEndEvent)
		})

		expect(onReorderStart).toHaveBeenCalledExactlyOnceWith('name')

		expect(onReorderEnd).toHaveBeenCalledExactlyOnceWith('name')
	})
})

describe('Grid row reorder lifecycle', () => {
	type Row = { name: string; age: number }

	const rows: Row[] = [
		{ name: 'Alice', age: 30 },
		{ name: 'Bob', age: 25 },
		{ name: 'Carol', age: 40 },
	]

	const rowKeys = rows.map((row) => row.name)

	it('forwards the dragged row key to onReorderStart and onReorderEnd', () => {
		const onReorderStart = vi.fn()

		const onReorderEnd = vi.fn()

		const { result } = renderHook(() =>
			useSortableList(
				useGridRowReorder<Row>({
					rowReorder: { onReorder: vi.fn(), onReorderStart, onReorderEnd },
					enabled: true,
					rows,
					rowKeys,
				}).sortable,
			),
		)

		act(() => {
			result.current.dndContextProps.onDragStart({ active: { id: 'Bob' } } as DragStartEvent)
		})

		// A cancel (Escape) still concludes the drag, so onReorderEnd fires.
		act(() => {
			result.current.dndContextProps.onDragCancel()
		})

		expect(onReorderStart).toHaveBeenCalledExactlyOnceWith('Bob')

		expect(onReorderEnd).toHaveBeenCalledExactlyOnceWith('Bob')
	})

	it('reports the move of a drop with the key of the row, not the string of the drag id', () => {
		const onReorder = vi.fn()

		const keyed = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' },
		]

		const { result } = renderHook(() =>
			useSortableList(
				useGridRowReorder({
					rowReorder: { onReorder },
					enabled: true,
					rows: keyed,
					rowKeys: keyed.map((row) => row.id),
				}).sortable,
			),
		)

		act(() => {
			result.current.dndContextProps.onDragEnd({
				active: { id: '1' },
				over: { id: '2' },
			} as DragEndEvent)
		})

		expect(onReorder).toHaveBeenCalledExactlyOnceWith([keyed[1], keyed[0]], {
			key: 1,
			from: 0,
			to: 1,
		})
	})

	it('reports the move of a menu move with the key of the row', () => {
		const onReorder = vi.fn()

		const keyed = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' },
			{ id: 3, name: 'Carol' },
		]

		const { result } = renderHook(() =>
			useGridRowReorder({
				rowReorder: { onReorder },
				enabled: true,
				rows: keyed,
				rowKeys: keyed.map((row) => row.id),
			}),
		)

		act(() => {
			result.current.moves.move('3', 'first')
		})

		expect(onReorder).toHaveBeenCalledExactlyOnceWith([keyed[2], keyed[0], keyed[1]], {
			key: 3,
			from: 2,
			to: 0,
		})
	})
})
