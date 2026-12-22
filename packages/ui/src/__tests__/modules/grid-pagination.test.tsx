import '../setup/grid-modules'
import { startTransition, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { act, renderUI, screen, setupUser } from '../helpers'

describe('Grid pagination', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const many: Row[] = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))

	const getKey = (row: Row) => row.id

	it('renders no pagination footer when pagination is omitted', () => {
		renderUI(<Grid columns={columns} rows={many} getKey={getKey} />)

		expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()

		// Every row renders: the grid did not slice.
		expect(screen.getByText('Row 25')).toBeInTheDocument()
	})

	it('shows pages of 10 rows in client mode under pagination={true}', () => {
		renderUI(<Grid columns={columns} rows={many} getKey={getKey} pagination />)

		expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument()

		expect(screen.getByText('Row 10')).toBeInTheDocument()

		expect(screen.queryByText('Row 11')).not.toBeInTheDocument()
	})

	describe('under maxHeight="fill"', () => {
		const root = () => document.querySelector('[data-slot="grid"]')

		it('shows pages of 10 rows and stamps the claim on its root', () => {
			renderUI(<Grid columns={columns} rows={many} getKey={getKey} maxHeight="fill" />)

			expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument()

			expect(screen.getByText('Row 10')).toBeInTheDocument()

			expect(screen.queryByText('Row 11')).not.toBeInTheDocument()

			expect(root()).toHaveAttribute('data-content-height')
		})

		it.each([
			['pagination={false}', { pagination: false }],
			['infiniteScroll', { infiniteScroll: { onLoadMore: () => {}, hasMore: false } }],
		] as const)('keeps its scroll region and claims nothing under %s', (_, props) => {
			renderUI(<Grid columns={columns} rows={many} getKey={getKey} maxHeight="fill" {...props} />)

			expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()

			expect(root()).not.toHaveAttribute('data-content-height')
		})

		it('stamps the claim on its root when it shows pages that the props give', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					maxHeight="fill"
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
				/>,
			)

			expect(screen.getByText('1–5 of 25')).toBeInTheDocument()

			expect(root()).toHaveAttribute('data-content-height')
		})

		it('shows every row and keeps the row reorder live under rowReorder', () => {
			renderUI(
				<Grid
					columns={[{ id: 'drag', handle: true }, ...columns]}
					rows={many}
					getKey={getKey}
					maxHeight="fill"
					rowReorder={{ onReorder: () => {} }}
				/>,
			)

			expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()

			expect(screen.getByText('Row 25')).toBeInTheDocument()

			expect(screen.getAllByRole('button', { name: /Reorder/ })[0]).toBeEnabled()
		})

		it('claims nothing under client grouping, which shows every group with no pages', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					maxHeight="fill"
					groupBy={{ value: 'name' }}
				/>,
			)

			expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()

			expect(root()).not.toHaveAttribute('data-content-height')
		})
	})

	it('hides the navigation when there is only one page', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={many.slice(0, 3)}
				getKey={getKey}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 10 } }}
			/>,
		)

		expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
	})

	describe('client mode', () => {
		it('shows the last page when the rows shrink under the current page', () => {
			const ui = (rows: Row[]) => (
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 4, pageSize: 5 } }}
				/>
			)

			const view = renderUI(ui(many))

			expect(screen.getByText('21–25 of 25')).toBeInTheDocument()

			// Three rows fit on one page, so no control could reach them.
			view.rerender(ui(many.slice(0, 3)))

			expect(screen.getByText('Row 1')).toBeInTheDocument()

			expect(screen.getByText('Row 3')).toBeInTheDocument()

			expect(screen.getByText('1–3 of 3')).toBeInTheDocument()
		})

		it('steps back from the shown page when the rows shrink under the current page', async () => {
			const ui = (rows: Row[]) => (
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 4, pageSize: 5 } }}
				/>
			)

			const view = renderUI(ui(many))

			// Three pages are left, and the view holds the stored page 5 to page 3.
			view.rerender(ui(many.slice(0, 15)))

			expect(screen.getByText('11–15 of 15')).toBeInTheDocument()

			await setupUser().click(screen.getByRole('button', { name: 'Previous page' }))

			expect(screen.getByText('6–10 of 15')).toBeInTheDocument()
		})

		it('keeps the first shown row on the page after a new page size, when the rows shrank', async () => {
			const user = setupUser()

			const onValueChange = vi.fn()

			renderUI(
				<Grid
					columns={columns}
					rows={[...many, ...[26, 27, 28, 29].map((id) => ({ id, name: `Row ${id}` }))]}
					getKey={getKey}
					// The stored page is past the end, so the grid shows the third page.
					pagination={{
						defaultValue: { pageIndex: 9, pageSize: 10 },
						pageSizeOptions: [5, 10],
						onValueChange,
					}}
				/>,
			)

			expect(screen.getByText('21–29 of 29')).toBeInTheDocument()

			await user.click(screen.getByRole('combobox', { name: 'Rows per page' }))

			await user.click(await screen.findByRole('option', { name: '5' }))

			expect(onValueChange).toHaveBeenLastCalledWith({ pageIndex: 4, pageSize: 5 })

			expect(screen.getByText('21–25 of 29')).toBeInTheDocument()
		})

		it('counts the rows and indexes them from 1 with an unbounded page size', () => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 0, pageSize: Infinity } }}
				/>,
			)

			expect(screen.getByText('1–25 of 25')).toBeInTheDocument()

			const indexes = Array.from(container.querySelectorAll('tbody tr[aria-rowindex]'), (row) =>
				row.getAttribute('aria-rowindex'),
			)

			// The header row holds index 1.
			expect(indexes.slice(0, 2)).toEqual(['2', '3'])
		})

		it('renders only the first page of rows', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
				/>,
			)

			expect(screen.getByText('Row 1')).toBeInTheDocument()

			expect(screen.getByText('Row 5')).toBeInTheDocument()

			expect(screen.queryByText('Row 6')).not.toBeInTheDocument()
		})

		it('advances to the next page (uncontrolled)', async () => {
			const user = setupUser()

			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
				/>,
			)

			await user.click(screen.getByRole('button', { name: 'Next page' }))

			expect(screen.getByText('Row 6')).toBeInTheDocument()

			expect(screen.queryByText('Row 1')).not.toBeInTheDocument()
		})

		it('advances two pages when two clicks land on one render', async () => {
			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 10 } }}
				/>,
			)

			// Both clicks dispatch in one task, before React commits either. A real
			// double-click commits between its clicks, so this is the programmatic
			// case. A control that reads its target from the rendered page index
			// computes the same page twice and advances one.
			await act(async () => {
				screen.getByRole('button', { name: 'Next page' }).click()

				screen.getByRole('button', { name: 'Next page' }).click()
			})

			expect(screen.getByRole('button', { current: 'page' })).toHaveTextContent('3')
		})

		it('stops at the last page when two clicks land on one render', async () => {
			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 1, pageSize: 10 } }}
				/>,
			)

			// The second updater applies to the index the first one left, one past
			// the last page. The engine sets no page count in client mode, so it
			// clamps only the lower bound.
			await act(async () => {
				screen.getByRole('button', { name: 'Next page' }).click()

				screen.getByRole('button', { name: 'Next page' }).click()
			})

			expect(screen.getByRole('button', { current: 'page' })).toHaveTextContent('3')

			expect(screen.getByText('21–25 of 25')).toBeInTheDocument()
		})
	})

	describe('server (manual) mode', () => {
		it('shows the supplied page verbatim without slicing, and counts from the supplied total', () => {
			// Page 3 (rows 11–15) handed in directly, as a server would return it.
			renderUI(
				<Grid
					columns={columns}
					rows={many.slice(10, 15)}
					getKey={getKey}
					pagination={{ value: { pageIndex: 2, pageSize: 5 }, rowCount: 25 }}
				/>,
			)

			expect(screen.getByText('Row 11')).toBeInTheDocument()

			expect(screen.getByText('Row 15')).toBeInTheDocument()

			expect(screen.getByText('11–15 of 25')).toBeInTheDocument()
		})

		it('steps back to the last page from a page past the end of the set', async () => {
			const onValueChange = vi.fn()

			renderUI(
				<Grid
					columns={columns}
					rows={[]}
					getKey={getKey}
					pagination={{ value: { pageIndex: 5, pageSize: 10 }, rowCount: 50, onValueChange }}
				/>,
			)

			await setupUser().click(screen.getByRole('button', { name: 'Previous page' }))

			expect(onValueChange).toHaveBeenLastCalledWith({ pageIndex: 4, pageSize: 10 })
		})

		it('keeps a way back when the set shrinks to one page under a later page', async () => {
			const onValueChange = vi.fn()

			const ui = (rows: Row[], rowCount: number) => (
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 4, pageSize: 5 }, rowCount, onValueChange }}
				/>
			)

			const view = renderUI(ui(many.slice(20), 25))

			view.rerender(ui([], 3))

			await setupUser().click(screen.getByRole('button', { name: 'Previous page' }))

			expect(onValueChange).toHaveBeenLastCalledWith({ pageIndex: 0, pageSize: 5 })

			view.rerender(ui(many.slice(0, 3), 3))

			expect(screen.getByText('1–3 of 3')).toBeInTheDocument()

			expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
		})

		it.each([
			['the page while its rows load', 1, 47, 'Page 2 of 5'],
			['a page past the end without a total', 4, 3, 'Page 5'],
		])('names %s in the status, and no range', (_, pageIndex, rowCount, status) => {
			renderUI(
				<Grid
					columns={columns}
					rows={[]}
					getKey={getKey}
					loading
					pagination={{ value: { pageIndex, pageSize: 10 }, rowCount }}
				/>,
			)

			expect(screen.getByText(status)).toHaveRole('status')

			expect(screen.queryByText(/0–0/)).not.toBeInTheDocument()
		})

		it('reads an unknown page count when the server supplies no total', () => {
			renderUI(
				<Grid
					columns={columns}
					rows={many.slice(0, 5)}
					getKey={getKey}
					pagination={{
						manual: true,
						value: { pageIndex: 0, pageSize: 5 },
						onValueChange: () => {},
					}}
				/>,
			)

			// A full page from a feed of unknown length: the reader can ask for more.
			expect(screen.getByText('Page 1')).toBeInTheDocument()

			expect(screen.queryByText('Page 1 of 1')).not.toBeInTheDocument()

			expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
		})
	})

	describe('controlled binding', () => {
		it.each([
			['the next page index on Next', 'Next page', 1],
			['the clicked page index', '3', 2],
		])('fires onValueChange with %s', async (_, button, pageIndex) => {
			const user = setupUser()

			const onValueChange = vi.fn()

			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ value: { pageIndex: 0, pageSize: 5 }, onValueChange }}
				/>,
			)

			await user.click(screen.getByRole('button', { name: button }))

			expect(onValueChange).toHaveBeenLastCalledWith({ pageIndex, pageSize: 5 })
		})

		it('reports no change for a press of the page that shows', async () => {
			const user = setupUser()

			const onValueChange = vi.fn()

			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ value: { pageIndex: 0, pageSize: 5 }, onValueChange }}
				/>,
			)

			await user.click(screen.getByRole('button', { name: '1' }))

			expect(onValueChange).not.toHaveBeenCalled()
		})

		it('keeps focus on Next when the consumer commits the last page in a transition', async () => {
			const user = setupUser()

			function Deferred() {
				const [pageIndex, setPageIndex] = useState(1)

				return (
					<Grid
						columns={columns}
						rows={many}
						getKey={getKey}
						pagination={{
							value: { pageIndex, pageSize: 10 },
							onValueChange: (next) => startTransition(() => setPageIndex(next.pageIndex)),
						}}
					/>
				)
			}

			renderUI(<Deferred />)

			// Page 2 of 3. The click commits once before the transition does, while
			// Next is still enabled; the transition's commit then disables it.
			await user.click(screen.getByRole('button', { name: 'Next page' }))

			const next = screen.getByRole('button', { name: 'Next page' })

			expect(next).toHaveAttribute('aria-disabled', 'true')

			expect(document.activeElement).toBe(next)
		})

		it('leaves focus outside the nav when a rejected navigation precedes a page change', async () => {
			const user = setupUser()

			function Rejecting() {
				const [pageIndex, setPageIndex] = useState(0)

				return (
					<>
						<button type="button" onClick={() => setPageIndex(2)}>
							Jump
						</button>

						<Grid
							columns={columns}
							rows={many}
							getKey={getKey}
							pagination={{ value: { pageIndex, pageSize: 10 }, onValueChange: () => {} }}
						/>
					</>
				)
			}

			renderUI(<Rejecting />)

			// The consumer drops the reader's Next, then drives a page change of its
			// own from a control outside the nav.
			await user.click(screen.getByRole('button', { name: 'Next page' }))

			await user.click(screen.getByRole('button', { name: 'Jump' }))

			expect(screen.getByRole('button', { current: 'page' })).toHaveTextContent('3')

			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Jump' }))
		})
	})

	describe('bounds', () => {
		it('disables Previous on the first page and Next on the last', () => {
			const { rerender } = renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ value: { pageIndex: 0, pageSize: 5 } }}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()

			expect(screen.getByRole('button', { name: 'Next page' })).not.toBeDisabled()

			rerender(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ value: { pageIndex: 4, pageSize: 5 } }}
				/>,
			)

			expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()

			expect(screen.getByRole('button', { name: 'Previous page' })).not.toBeDisabled()
		})
	})

	describe('status', () => {
		it('shows the row range for the current page and tracks navigation (client mode)', async () => {
			const user = setupUser()

			renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
				/>,
			)

			// 25 rows at size 5 → "1–5 of 25" on the first page.
			expect(screen.getByText('1–5 of 25')).toBeInTheDocument()

			await user.click(screen.getByRole('button', { name: 'Next page' }))

			expect(screen.getByText('6–10 of 25')).toBeInTheDocument()
		})
	})

	describe('page-size picker', () => {
		it('renders only when pageSizeOptions is supplied', () => {
			const { rerender } = renderUI(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 }, pageSizeOptions: [5, 10] }}
				/>,
			)

			// The trigger carries the "Rows per page" accessible name and a compact
			// "{n} / page" label.
			expect(screen.getByRole('combobox', { name: 'Rows per page' })).toBeInTheDocument()

			expect(screen.getByText('5 / page')).toBeInTheDocument()

			rerender(
				<Grid
					columns={columns}
					rows={many}
					getKey={getKey}
					pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
				/>,
			)

			expect(screen.queryByRole('combobox', { name: 'Rows per page' })).not.toBeInTheDocument()
		})
	})

	describe('name of the nav', () => {
		const paged = { defaultValue: { pageIndex: 0, pageSize: 5 } }

		it('takes the name from the aria-label of the grid', () => {
			renderUI(
				<>
					<Grid
						columns={columns}
						rows={many}
						getKey={getKey}
						pagination={paged}
						tableProps={{ 'aria-label': 'Orders' }}
					/>

					<Grid
						columns={columns}
						rows={many}
						getKey={getKey}
						pagination={paged}
						tableProps={{ 'aria-label': 'Invoices' }}
					/>
				</>,
			)

			expect(screen.getByRole('navigation', { name: 'Orders pagination' })).toBeInTheDocument()

			expect(screen.getByRole('navigation', { name: 'Invoices pagination' })).toBeInTheDocument()

			expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
		})

		it('takes the name from the aria-labelledby of the grid', () => {
			renderUI(
				<>
					<h2 id="orders-title">Orders</h2>

					<Grid
						columns={columns}
						rows={many}
						getKey={getKey}
						pagination={paged}
						tableProps={{ 'aria-labelledby': 'orders-title' }}
					/>
				</>,
			)

			expect(screen.getByRole('navigation', { name: 'Orders pagination' })).toBeInTheDocument()
		})
	})

	describe('behind client grouping, which shows every group with no pages', () => {
		const grouped: GridColumn<Row>[] = [
			{ ...(columns[0] as GridColumn<Row>), value: (row) => row.name, groupable: true },
		]

		it('starts at the page and the size of defaultValue when the grouping ends', async () => {
			renderUI(
				<Grid
					columns={grouped}
					rows={many}
					getKey={getKey}
					groupBy={{ defaultValue: 'name', groupButton: true }}
					pagination={{ defaultValue: { pageIndex: 1, pageSize: 5 } }}
				/>,
			)

			expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()

			await setupUser().click(screen.getByRole('button', { name: 'Ungroup' }))

			expect(screen.getByText('6–10 of 25')).toBeInTheDocument()
		})
	})
})
