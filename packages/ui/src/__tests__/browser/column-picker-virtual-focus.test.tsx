import { describe, expect, it } from 'vitest'
import { ColumnPicker } from '../../components/column-picker'
import { OVERSCAN } from '../../primitives/virtual/virtual-policy'
import { act, fireEvent, getSlot, renderUI, screen, setupUser, waitFor } from '../helpers'

/**
 * The focus of a virtualized ColumnPicker column (real browser; jsdom renders no
 * windowed rows). The window keeps the active row out of view, so a scroll does
 * not unmount the row that holds the focus and the Tab stop of the column.
 */
describe('the focus of a virtualized ColumnPicker column (real browser)', () => {
	type Row = { id: string }

	const rows: Row[] = Array.from({ length: 300 }, (_, index) => ({ id: `Row ${index + 1}` }))

	function renderColumn() {
		const view = renderUI(
			<div style={{ width: '320px' }}>
				<ColumnPicker<Row>
					aria-label="Rows"
					items={rows}
					levels={[{ label: 'Rows' }]}
					getKey={(row) => row.id}
					getLabel={(row) => row.id}
					getState={() => 'unchecked'}
					onToggle={() => {}}
					onToggleMany={() => {}}
				/>
			</div>,
		)

		const list = getSlot(view.container, 'column-picker-list')

		const scrollTo = (top: number) =>
			act(() => {
				list.scrollTop = top

				fireEvent.scroll(list)
			})

		return { list, scrollTo }
	}

	it('keeps the focused row mounted and focused when it scrolls out of view', async () => {
		const { scrollTo } = renderColumn()

		const first = await screen.findByRole('checkbox', { name: 'Row 1' })

		act(() => first.focus())

		scrollTo(6000)

		await waitFor(() =>
			expect(screen.getByRole('checkbox', { name: 'Row 160' })).toBeInTheDocument(),
		)

		expect(screen.getByRole('checkbox', { name: 'Row 1' })).toHaveFocus()
	})

	it('keeps the focused row mounted and focused when it drops below the window', async () => {
		const user = setupUser()

		const { scrollTo } = renderColumn()

		act(() => screen.getByRole('checkbox', { name: 'Row 1' }).focus())

		await user.keyboard('{End}')

		const last = await screen.findByRole('checkbox', { name: 'Row 300' })

		await waitFor(() => expect(last).toHaveFocus())

		scrollTo(0)

		await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Row 1' })).toBeInTheDocument())

		expect(last).toHaveFocus()
	})

	it('keeps one Tab stop on the active row after it scrolls out of view', async () => {
		const user = setupUser()

		const { scrollTo } = renderColumn()

		act(() => screen.getByRole('checkbox', { name: 'Row 1' }).focus())

		await user.keyboard('{ArrowDown}')

		scrollTo(6000)

		await waitFor(() =>
			expect(screen.getByRole('checkbox', { name: 'Row 160' })).toBeInTheDocument(),
		)

		const tabbable = screen.getAllByRole('checkbox').filter((box) => box.tabIndex === 0)

		expect(tabbable).toEqual([screen.getByRole('checkbox', { name: 'Row 2' })])
	})

	it('renders the shared overscan above the rows in view', async () => {
		const { list, scrollTo } = renderColumn()

		const first = await screen.findByRole('checkbox', { name: 'Row 1' })

		const pitch = getSlot(list, 'column-picker-row').getBoundingClientRect().height

		act(() => first.focus())

		scrollTo(100 * pitch)

		const indexes = () =>
			Array.from(list.querySelectorAll<HTMLElement>('[data-slot="column-picker-row"]'), (row) =>
				Number(row.dataset.index),
			)

		// Row 1 holds the focus, so the window keeps it above the overscan.
		await waitFor(() => expect(indexes()).toContain(100 - OVERSCAN))

		expect(indexes()).not.toContain(100 - OVERSCAN - 1)
	})
})
