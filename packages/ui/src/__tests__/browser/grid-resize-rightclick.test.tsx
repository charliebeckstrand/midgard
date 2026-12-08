import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { fireEvent, frames, renderUI, waitFor } from '../helpers'
import { gridHeader } from '../helpers/grid-cells'
import { dragResize, resizeHandle } from './helpers/resize-handle'

/**
 * A right-click on the column resize handle must not begin a drag-resize. The
 * context menu that the same press opens can swallow its release, so a resize
 * started on a right-click would not end, and the column would stay stuck
 * tracking the pointer. Proven against real layout: the column width only
 * moves for a primary-button drag.
 */
describe('grid resize handle: right-click (real browser)', () => {
	type Row = { id: number; name: string; age: number }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, width: '200px', minWidth: 80 },
		{ id: 'age', title: 'Age', cell: (row) => row.age, width: '120px' },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice', age: 30 },
		{ id: 2, name: 'Bob', age: 25 },
	]

	const getKey = (row: Row) => row.id

	function setup() {
		const { container } = renderUI(
			<div style={{ width: '400px' }}>
				<Grid resizable columns={columns} rows={rows} getKey={getKey} />
			</div>,
		)

		const separator = resizeHandle(container, 'Name')

		const nameHeader = gridHeader(container, 'name')

		return { container, separator, nameHeader }
	}

	// Auto-fit sizes the columns on mount; wait for the engine width so the drag
	// starts on a settled target.
	async function settled() {
		await frames()
	}

	// Both context-menu gestures: a plain right-click, and the macOS Ctrl+click
	// (button 0 + ctrlKey) that would slip past a button-only guard.
	for (const { name, init } of [
		{ name: 'right-button', init: { button: 2 } as const },
		{ name: 'Ctrl+click', init: { button: 0, ctrlKey: true } as const },
	]) {
		it(`does not resize on a ${name} drag whose release the menu swallows`, async () => {
			const { container, separator, nameHeader } = setup()

			await settled()

			const startWidth = nameHeader.getBoundingClientRect().width

			const rect = separator.getBoundingClientRect()

			const startX = rect.left + rect.width / 2

			const y = rect.top + rect.height / 2

			const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientY: y }

			// Press, then move, and never release, the way an opening context menu
			// strands the gesture.
			fireEvent.pointerDown(separator, { ...mouse, ...init, clientX: startX })

			fireEvent.pointerMove(separator, { ...mouse, ...init, clientX: startX + 80 })

			// No resize engaged: nothing is mid-resize and the width held.
			expect(container.querySelector('[data-resizing]')).toBeNull()

			// A further move (pointer still traveling) must not drag the column either.
			fireEvent.pointerMove(separator, { ...mouse, clientX: startX + 160 })

			expect(nameHeader.getBoundingClientRect().width).toBeCloseTo(startWidth, 0)
		})
	}

	it('still resizes on a primary-button drag', async () => {
		const { separator, nameHeader } = setup()

		await settled()

		const startWidth = nameHeader.getBoundingClientRect().width

		dragResize(separator, 80)

		await waitFor(() =>
			expect(nameHeader.getBoundingClientRect().width).toBeGreaterThan(startWidth + 40),
		)
	})
})
