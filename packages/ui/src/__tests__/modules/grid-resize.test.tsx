import '../setup/grid-modules'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { act, fireEvent, frame, holdPointer, renderUI, screen, setupUser } from '../helpers'

describe('Grid resizable columns', () => {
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

	it.each([
		['when resizable', { resizable: true }],
		['by default', {}],
	])('renders a resize separator for each data column %s', (_, props) => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} {...props} />)

		expect(screen.getByRole('separator', { name: 'Resize Name' })).toBeInTheDocument()

		expect(screen.getByRole('separator', { name: 'Resize Age' })).toBeInTheDocument()
	})

	it('renders no separators when resizable is off', () => {
		renderUI(<Grid resizable={false} columns={columns} rows={rows} getKey={getKey} />)

		expect(screen.queryByRole('separator')).not.toBeInTheDocument()
	})

	it('keeps the automatic layout while the browser sizes the columns', () => {
		const { container } = renderUI(<Grid resizable columns={columns} rows={rows} getKey={getKey} />)

		const table = container.querySelector('table')

		expect(table).toHaveAttribute('data-grid-fit-layout', 'fill')

		// A `width` seed is a width that the layout keeps. The table has no width.
		const cols = container.querySelectorAll('colgroup col')

		expect((cols[0] as HTMLElement).style.width).toBe('200px')

		expect((table as HTMLElement).style.width).toBe('')
	})

	it('lays saved widths out with a fixed-width colgroup', () => {
		const { container } = renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ defaultValue: { name: 200, age: 120 } }}
			/>,
		)

		const table = container.querySelector('table')

		expect(table).toHaveClass('table-fixed')

		expect(table).not.toHaveAttribute('data-grid-fit-layout')

		const cols = container.querySelectorAll('colgroup col')

		expect(cols).toHaveLength(columns.length)

		// Each column takes its own pixel width and the table is their sum, so a
		// resize grows or shrinks one column (and the table) without redistributing.
		expect((cols[0] as HTMLElement).style.width).toBe('200px')

		expect((cols[1] as HTMLElement).style.width).toBe('120px')

		expect((table as HTMLElement).style.width).toBe('320px')
	})

	it('uses auto layout with no colgroup when resizable is off', () => {
		const { container } = renderUI(
			<Grid resizable={false} columns={columns} rows={rows} getKey={getKey} />,
		)

		expect(container.querySelector('table')).not.toHaveClass('table-fixed')

		expect(container.querySelector('colgroup')).not.toBeInTheDocument()
	})

	it('omits a separator on the selection column', () => {
		renderUI(
			<Grid
				resizable
				columns={[{ id: 'select', selectable: true }, ...columns]}
				rows={rows}
				getKey={getKey}
			/>,
		)

		// One per data column, none for the selection column.
		expect(screen.getAllByRole('separator')).toHaveLength(2)
	})

	it('sizes a width-less selection column to a natural checkbox width', () => {
		const { container } = renderUI(
			<Grid
				resizable
				columns={[{ id: 'select', selectable: true }, ...columns]}
				rows={rows}
				getKey={getKey}
				columnSizing={{ defaultValue: { name: 200, age: 120 } }}
			/>,
		)

		// The checkbox column holds a narrow natural width rather than the
		// 150px default a width-less column would otherwise take.
		const cols = container.querySelectorAll('colgroup col')

		expect((cols[0] as HTMLElement).style.width).toBe('48px')
	})

	it('lets the selection column override its natural width', () => {
		const { container } = renderUI(
			<Grid
				resizable
				columns={[{ id: 'select', selectable: true, width: '64px' }, ...columns]}
				rows={rows}
				getKey={getKey}
			/>,
		)

		const cols = container.querySelectorAll('colgroup col')

		expect((cols[0] as HTMLElement).style.width).toBe('64px')
	})

	it('sizes data-column headers from the sizing state in the fixed layout', () => {
		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ defaultValue: { name: 200, age: 120 } }}
			/>,
		)

		const [nameHeader, ageHeader] = screen.getAllByRole('columnheader')

		expect(nameHeader).toHaveStyle({ width: '200px' })

		expect(ageHeader).toHaveStyle({ width: '120px' })
	})

	it('exposes the width on the separator for assistive tech', () => {
		renderUI(<Grid resizable columns={columns} rows={rows} getKey={getKey} />)

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		expect(handle).toHaveAttribute('aria-valuenow', '200')

		expect(handle).toHaveAttribute('aria-valuemin', '80')

		// A column with no maximum width keeps its width inside the range.
		expect(Number(handle.getAttribute('aria-valuemax'))).toBeGreaterThanOrEqual(200)
	})

	const keyboardCases: [string, string, GridColumn<Row>[], number][] = [
		// 200 + COLUMN_RESIZE_STEP (16)
		['widens a column with ArrowRight', '{ArrowRight}', columns, 216],
		['narrows a column with ArrowLeft', '{ArrowLeft}', columns, 184],
		['snaps to the minimum width with Home', '{Home}', columns, 80],
		[
			'snaps to the maximum width with End when the column is bounded',
			'{End}',
			[{ id: 'name', title: 'Name', cell: (row) => row.name, width: '200px', maxWidth: 400 }],
			400,
		],
		// 90 - 16 = 74, clamped up to the 80px minimum.
		[
			'clamps to the column minimum width',
			'{ArrowLeft}',
			[{ id: 'name', title: 'Name', cell: (row) => row.name, width: '90px', minWidth: 80 }],
			80,
		],
	]

	it.each(keyboardCases)('%s', async (_, key, keyed, width) => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={keyed}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onValueChange }}
			/>,
		)

		screen.getByRole('separator', { name: 'Resize Name' }).focus()

		await user.keyboard(key)

		expect(onValueChange).toHaveBeenLastCalledWith({ name: width })
	})

	it('jumps a coarse step with PageUp and PageDown', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onValueChange }}
			/>,
		)

		screen.getByRole('separator', { name: 'Resize Name' }).focus()

		// 200 + COLUMN_RESIZE_PAGE_STEP (64)
		await user.keyboard('{PageUp}')

		expect(onValueChange).toHaveBeenLastCalledWith({ name: 264 })

		// 264 - 64, back to the start
		await user.keyboard('{PageDown}')

		expect(onValueChange).toHaveBeenLastCalledWith({ name: 200 })
	})

	// A chord such as Alt+ArrowLeft (history back) is for the browser.
	it.each([
		['Alt+ArrowLeft', 'ArrowLeft', { altKey: true }],
		['Ctrl+End', 'End', { ctrlKey: true }],
		['Cmd+ArrowRight', 'ArrowRight', { metaKey: true }],
	])('ignores %s and keeps its default', (_name, key, modifier) => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onValueChange }}
			/>,
		)

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		const proceeded = fireEvent.keyDown(handle, { key, ...modifier })

		expect(proceeded).toBe(true)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('reflects controlled column widths on the header', () => {
		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ value: { name: 320, age: 120 } }}
			/>,
		)

		expect(screen.getAllByRole('columnheader')[0]).toHaveStyle({ width: '320px' })
	})

	// A right-click opens the context menu, which can swallow the release, so a
	// resize begun on a right-click would not end: the column would stay stuck
	// tracking the pointer. The handle starts a resize on a primary press only.
	it.each([
		['a right-button press', { button: 2 }],
		['a macOS Ctrl+click (button 0 + ctrlKey)', { button: 0, ctrlKey: true }],
	])('does not start a resize on %s', (_, init) => {
		renderUI(<Grid resizable columns={columns} rows={rows} getKey={getKey} />)

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		const held = holdPointer(handle, { clientX: 200, ...init })

		expect(handle).not.toHaveAttribute('data-resizing')

		held.release()
	})

	// Without a capture, the element under the pointer sets the cursor. A cell or a
	// control with its own cursor then replaces the resize cursor mid-drag.
	it('captures the pointer on the handle for a primary-button press', () => {
		renderUI(<Grid resizable columns={columns} rows={rows} getKey={getKey} />)

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		const held = holdPointer(handle, { clientX: 200 })

		expect(handle.hasPointerCapture(1)).toBe(true)

		held.release()
	})

	it.each([
		['a right-button press', { button: 2 }],
		['a macOS Ctrl+click', { button: 0, ctrlKey: true }],
		[
			'a second touch (not the primary pointer)',
			{ pointerType: 'touch', isPrimary: false, button: 0 },
		],
	])('does not capture the pointer on %s', (_, init) => {
		renderUI(<Grid resizable columns={columns} rows={rows} getKey={getKey} />)

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, clientX: 200, ...init })

		expect(handle.hasPointerCapture(1)).toBe(false)
	})

	// A column drag-resize sweeps the pointer across the rows; the shared
	// `<Table hover>` wash would light each one up mid-drag, so the grid drops it
	// until the drag ends.
	it('drops the hover wash while a column resize is in flight', () => {
		const { container } = renderUI(
			<Grid resizable hover columns={columns} rows={rows} getKey={getKey} />,
		)

		const table = container.querySelector('table')

		// The `hover` grid paints the shared `<Table hover>` wash at rest.
		expect(table?.className).toContain(
			'[&>tbody>tr]:hover:[--row-wash:color-mix(in_oklab,var(--color-zinc-950)_5%,transparent)]',
		)

		const held = holdPointer(screen.getByRole('separator', { name: 'Resize Name' }), {
			clientX: 200,
		})

		expect(table?.className).not.toContain(
			'[&>tbody>tr]:hover:[--row-wash:color-mix(in_oklab,var(--color-zinc-950)_5%,transparent)]',
		)

		held.release()
	})

	// The drag lifecycle brackets a pointer resize: the grid holds the column on
	// the press of a mouse, and clears it on the release.
	it('fires onResizeStart on a primary-button press and onResizeEnd on release', () => {
		const onResizeStart = vi.fn()

		const onResizeEnd = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeStart, onResizeEnd }}
			/>,
		)

		const held = holdPointer(screen.getByRole('separator', { name: 'Resize Name' }), {
			clientX: 200,
		})

		expect(onResizeStart).toHaveBeenCalledExactlyOnceWith('name')

		expect(onResizeEnd).not.toHaveBeenCalled()

		held.release()

		expect(onResizeEnd).toHaveBeenCalledExactlyOnceWith('name')
	})

	// The press calls `preventDefault`, so the browser does not focus the handle.
	it('focuses the handle on a press, so the arrow keys resize next', () => {
		renderUI(<Grid resizable columns={columns} rows={rows} getKey={getKey} />)

		const name = screen.getByRole('separator', { name: 'Resize Name' })

		const held = holdPointer(name, { clientX: 200 })

		expect(name).toHaveFocus()

		held.release()
	})

	// Escape cancels the drag. The column gets the width of the start again, and
	// a later move of the held pointer resizes nothing.
	it('ends a drag on Escape at the width of its start', () => {
		const onResizeEnd = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeEnd }}
			/>,
		)

		const name = screen.getByRole('separator', { name: 'Resize Name' })

		const width = Number(name.getAttribute('aria-valuenow'))

		const held = holdPointer(name, { clientX: 200 })

		held.move({ clientX: 240 })

		fireEvent.keyDown(window, { key: 'Escape' })

		expect(onResizeEnd).toHaveBeenCalledExactlyOnceWith('name')

		expect(name).not.toHaveAttribute('data-resizing')

		expect(Number(name.getAttribute('aria-valuenow'))).toBe(width)

		held.move({ clientX: 300 })

		expect(Number(name.getAttribute('aria-valuenow'))).toBe(width)

		held.release()

		expect(onResizeEnd).toHaveBeenCalledOnce()
	})

	// A press that Escape cancels before a move writes no width, so a persisting
	// reader of the widths saves no automatic width.
	it('reports no width when Escape cancels a press before a move', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onValueChange }}
			/>,
		)

		const name = screen.getByRole('separator', { name: 'Resize Name' })

		const held = holdPointer(name, { clientX: 200 })

		fireEvent.keyDown(window, { key: 'Escape' })

		held.release()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	// A cancel after a move gives the consumer the widths that it held at the
	// press, and not the copy of the automatic layout.
	it.each([
		['no widths', undefined, {}],
		['saved widths', { name: 150 }, { name: 150 }],
	])(
		'reports %s again when Escape cancels a drag that moved',
		async (_name, defaultValue, held) => {
			const onValueChange = vi.fn()

			renderUI(
				<Grid
					resizable
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnSizing={{ defaultValue, onValueChange }}
				/>,
			)

			const name = screen.getByRole('separator', { name: 'Resize Name' })

			const width = Number(name.getAttribute('aria-valuenow'))

			const press = holdPointer(name, { clientX: 200 })

			press.move({ clientX: 240 })

			await act(() => frame())

			expect(onValueChange).toHaveBeenLastCalledWith(expect.objectContaining({ name: width + 40 }))

			fireEvent.keyDown(window, { key: 'Escape' })

			press.release()

			expect(onValueChange).toHaveBeenLastCalledWith(held)

			expect(Number(name.getAttribute('aria-valuenow'))).toBe(width)
		},
	)

	it('reports the held widths again when a drag ends where it started', async () => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onValueChange }}
			/>,
		)

		const press = holdPointer(screen.getByRole('separator', { name: 'Resize Name' }), {
			clientX: 200,
		})

		press.move({ clientX: 240 })

		await act(() => frame())

		press.move({ clientX: 200 })

		press.release()

		expect(onValueChange).toHaveBeenLastCalledWith({})
	})

	it('reports a dragged width inside the bounds of the column', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={[
					{ id: 'name', title: 'Name', cell: (row) => row.name, minWidth: 80, maxWidth: 300 },
				]}
				rows={rows}
				getKey={getKey}
				columnSizing={{ defaultValue: { name: 200 }, onValueChange }}
			/>,
		)

		const name = screen.getByRole('separator', { name: 'Resize Name' })

		for (const [clientX, width] of [
			[900, 300],
			[-900, 80],
		]) {
			const press = holdPointer(name, { clientX: 0 })

			press.move({ clientX })

			press.release()

			expect(onValueChange).toHaveBeenLastCalledWith({ name: width })
		}
	})

	// While a pen or a mouse resizes, the touch of a palm on another handle is a primary
	// press too. It starts no second drag.
	it('keeps the drag on its column when a palm touches another handle', () => {
		const onResizeStart = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeStart }}
			/>,
		)

		const name = screen.getByRole('separator', { name: 'Resize Name' })

		const age = screen.getByRole('separator', { name: 'Resize Age' })

		const held = holdPointer(name, { pointerType: 'pen', clientX: 200, clientY: 0 })

		held.move({ clientX: 240, clientY: 0 })

		const palm = holdPointer(age, { pointerId: 2, pointerType: 'touch', clientX: 320, clientY: 0 })

		palm.move({ clientX: 360, clientY: 0 })

		expect(onResizeStart).toHaveBeenCalledExactlyOnceWith('name')

		expect(name).toHaveAttribute('data-resizing')

		expect(age).not.toHaveAttribute('data-resizing')

		palm.release()

		held.release()
	})

	// The handle keeps the vertical pan, so a finger resizes only once it moves
	// along the x axis. A vertical swipe is the scroll of the page.
	it('resizes with a finger only when it moves along the x axis', () => {
		const onResizeStart = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeStart }}
			/>,
		)

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		const width = handle.getAttribute('aria-valuenow')

		const pan = holdPointer(handle, { pointerType: 'touch', clientX: 200, clientY: 0 })

		pan.move({ clientX: 204, clientY: 40 })

		pan.move({ clientX: 260, clientY: 40 })

		pan.release()

		expect(onResizeStart).not.toHaveBeenCalled()

		expect(handle).toHaveAttribute('aria-valuenow', width)

		const drag = holdPointer(handle, { pointerType: 'touch', clientX: 200, clientY: 0 })

		drag.move({ clientX: 206, clientY: 0 })

		expect(onResizeStart).not.toHaveBeenCalled()

		drag.move({ clientX: 240, clientY: 4 })

		expect(onResizeStart).toHaveBeenCalledExactlyOnceWith('name')

		drag.release()

		expect(handle).toHaveAttribute('aria-valuenow', String(Number(width) + 40))
	})

	it('fires onResizeEnd when the grid unmounts during a drag', () => {
		const onResizeEnd = vi.fn()

		const view = renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeEnd }}
			/>,
		)

		const held = holdPointer(screen.getByRole('separator', { name: 'Resize Name' }), {
			clientX: 200,
		})

		view.unmount()

		expect(onResizeEnd).toHaveBeenCalledExactlyOnceWith('name')

		held.release()

		expect(onResizeEnd).toHaveBeenCalledOnce()
	})

	// A pen has no implicit capture. A pen that leaves the thin handle while the
	// press waits must still send its release to the handle.
	it('captures a pen at the press, before the press drags', () => {
		const onResizeStart = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeStart }}
			/>,
		)

		const handle = screen.getByRole('separator', { name: 'Resize Name' })

		const held = holdPointer(handle, { pointerType: 'pen', clientX: 200, clientY: 0 })

		expect(handle.hasPointerCapture(1)).toBe(true)

		expect(onResizeStart).not.toHaveBeenCalled()

		held.release()
	})

	// A handle that leaves during its drag gets no release. The drag must end, or
	// the grid stays in a resize and no other handle can start one.
	it('ends the drag when its header leaves during the drag', () => {
		const onResizeEnd = vi.fn()

		const view = renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeEnd }}
			/>,
		)

		holdPointer(screen.getByRole('separator', { name: 'Resize Name' }), { clientX: 200 })

		const [, age] = columns

		view.rerender(
			<Grid
				resizable
				columns={age ? [age] : []}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeEnd }}
			/>,
		)

		expect(onResizeEnd).toHaveBeenCalledExactlyOnceWith('name')

		const handle = screen.getByRole('separator', { name: 'Resize Age' })

		const width = Number(handle.getAttribute('aria-valuenow'))

		const drag = holdPointer(handle, { pointerId: 2, clientX: 300 })

		drag.move({ clientX: 340 })

		drag.release()

		expect(handle).toHaveAttribute('aria-valuenow', String(width + 40))
	})

	it('does not fire the resize lifecycle for a keyboard nudge', async () => {
		const user = setupUser()

		const onResizeStart = vi.fn()

		const onResizeEnd = vi.fn()

		const onValueChange = vi.fn()

		renderUI(
			<Grid
				resizable
				columns={columns}
				rows={rows}
				getKey={getKey}
				columnSizing={{ onResizeStart, onResizeEnd, onValueChange }}
			/>,
		)

		screen.getByRole('separator', { name: 'Resize Name' }).focus()

		await user.keyboard('{ArrowRight}')

		// The width commits, but a keyboard nudge has no drag lifecycle.
		expect(onValueChange).toHaveBeenCalled()

		expect(onResizeStart).not.toHaveBeenCalled()

		expect(onResizeEnd).not.toHaveBeenCalled()
	})
})
