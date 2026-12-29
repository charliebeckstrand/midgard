import { createRef, useLayoutEffect, useRef } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridColumn, GridHandle, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { act, frames, getSlot, present, renderUI, waitFor } from '../helpers'

/**
 * The `scrollToRow` command of the grid's `ref`. The row goes under the sticky
 * header, in a body that renders each row and in one that windows them.
 */
describe('grid scrollToRow (real browser)', () => {
	type Row = { id: string; name: string; tens: string }

	const rows: Row[] = Array.from({ length: 300 }, (_, index) => ({
		id: `r${index}`,
		name: `Row ${index}`,
		tens: `Tens ${Math.floor(index / 10)}`,
	}))

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', value: (row) => row.name, cell: (row) => row.name },
		{ id: 'tens', title: 'Tens', value: (row) => row.tens, cell: (row) => row.tens },
	]

	const base: GridProps<Row> = {
		columns,
		rows,
		getKey: (row) => row.id,
		maxHeight: '400px',
		header: { position: 'sticky' },
	}

	/** The distance from the bottom of the header to the row with this name, in pixels. */
	const readGap = (container: HTMLElement, name: string) => {
		const row = present(
			[...container.querySelectorAll('tbody tr[data-grid-row]')].find((each) =>
				each.textContent?.startsWith(name),
			),
			name,
		)

		const head = present(container.querySelector('th'), 'the header')

		return row.getBoundingClientRect().top - head.getBoundingClientRect().bottom
	}

	it.each<[string, Partial<GridProps<Row>>]>([
		['a short grid', { rows: rows.slice(0, 90) }],
		['a long grid', {}],
		['a long grid with subtitles', { rowSection: (row) => row.tens }],
		['a long grid with groups', { groupBy: { value: 'tens', defaultExpanded: true } }],
	])('puts the row under the header in %s', async (_, props) => {
		const handle = createRef<GridHandle>()

		const { container } = renderUI(<Grid<Row> ref={handle} {...base} {...props} />)

		await waitFor(() => readGap(container, 'Row 1'))

		await frames(5)

		act(() => handle.current?.scrollToRow('r65'))

		await waitFor(() => expect(Math.abs(readGap(container, 'Row 65'))).toBeLessThanOrEqual(1))

		// A row above the view comes back to the same place.
		act(() => handle.current?.scrollToRow('r20'))

		await waitFor(() => expect(Math.abs(readGap(container, 'Row 20'))).toBeLessThanOrEqual(1))
	})

	it('goes to the row when the layout effect that mounts the grid asks for it', async () => {
		function Harness() {
			const handle = useRef<GridHandle>(null)

			useLayoutEffect(() => handle.current?.scrollToRow('r150'), [])

			return <Grid<Row> ref={handle} {...base} rowSection={(row) => row.tens} />
		}

		const { container } = renderUI(<Harness />)

		await waitFor(() => expect(Math.abs(readGap(container, 'Row 150'))).toBeLessThanOrEqual(1))
	})

	it('goes to the same row when the rows change before a hidden grid shows', async () => {
		const handle = createRef<GridHandle>()

		const panel = (display: string, shown: Row[]) => (
			<div style={{ display }}>
				<Grid<Row> ref={handle} {...base} rows={shown} />
			</div>
		)

		const { container, rerender } = renderUI(panel('none', rows))

		await frames(5)

		act(() => handle.current?.scrollToRow('r150'))

		rerender(panel('none', rows.slice(50)))

		rerender(panel('block', rows.slice(50)))

		await waitFor(() => expect(Math.abs(readGap(container, 'Row 150'))).toBeLessThanOrEqual(1))
	})

	it('goes back to the first row', async () => {
		const handle = createRef<GridHandle>()

		const { container } = renderUI(<Grid<Row> ref={handle} {...base} />)

		await waitFor(() => readGap(container, 'Row 1'))

		act(() => handle.current?.scrollToRow('r65'))

		await waitFor(() => readGap(container, 'Row 65'))

		act(() => handle.current?.scrollToRow('r0'))

		await waitFor(() => expect(getSlot(container, 'grid-scroll').scrollTop).toBe(0))
	})

	it('goes to the row after the grid takes groups', async () => {
		const handle = createRef<GridHandle>()

		const { container, rerender } = renderUI(<Grid<Row> ref={handle} {...base} />)

		await waitFor(() => readGap(container, 'Row 1'))

		rerender(<Grid<Row> ref={handle} {...base} groupBy={{ value: 'tens' }} />)

		await waitFor(() => readGap(container, 'Row 1'))

		act(() => handle.current?.scrollToRow('r65'))

		await waitFor(() => expect(Math.abs(readGap(container, 'Row 65'))).toBeLessThanOrEqual(1))
	})

	it('goes to the row of the mount one time only', async () => {
		function Harness({ shown }: { shown: Row[] }) {
			const handle = useRef<GridHandle>(null)

			useLayoutEffect(() => handle.current?.scrollToRow('r150'), [])

			return <Grid<Row> ref={handle} {...base} rows={shown} />
		}

		const { container, rerender } = renderUI(<Harness shown={rows} />)

		await waitFor(() => expect(Math.abs(readGap(container, 'Row 150'))).toBeLessThanOrEqual(1))

		const region = getSlot(container, 'grid-scroll')

		await frames(5)

		region.scrollTop = 0

		await waitFor(() => readGap(container, 'Row 1'))

		rerender(<Harness shown={rows.slice(0, 250)} />)

		await frames(5)

		expect(region.scrollTop).toBe(0)
	})

	it('scrolls the page to a row of a grid with no scroll region', () => {
		const handle = createRef<GridHandle>()

		const { container } = renderUI(
			<Grid<Row>
				ref={handle}
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				pagination={false}
			/>,
		)

		act(() => handle.current?.scrollToRow('r65'))

		const row = present(container.querySelector('tr[data-grid-row="r65"]'), 'the row')

		expect(Math.abs(row.getBoundingClientRect().top)).toBeLessThanOrEqual(1)
	})

	it.each([90, 300])('does nothing for a row of a closed group, of %i rows', async (count) => {
		const handle = createRef<GridHandle>()

		const { container } = renderUI(
			<Grid<Row> ref={handle} {...base} rows={rows.slice(0, count)} groupBy={{ value: 'tens' }} />,
		)

		await waitFor(() => readGap(container, 'Row 1'))

		act(() => handle.current?.scrollToRow('r59'))

		await waitFor(() => readGap(container, 'Row 60'))

		const header = [...container.querySelectorAll('tbody tr')].find((row) =>
			row.textContent?.startsWith('Tens 6'),
		)

		act(() => present(header?.querySelector('button'), 'the toggle of the group').click())

		await waitFor(() =>
			expect(header?.querySelector('[aria-expanded="false"]') ?? null).not.toBeNull(),
		)

		const region = getSlot(container, 'grid-scroll')

		region.scrollTop = 0

		await frames(5)

		act(() => {
			handle.current?.scrollToRow('r65')

			handle.current?.scrollToRow('none')
		})

		await frames(5)

		expect(region.scrollTop).toBe(0)
	})
})
