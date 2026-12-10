import { useEffect, useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { renderUI, screen, waitFor } from '../helpers'
import { budget } from './helpers/wall-clock'

/**
 * A virtualized fill-height grid whose rows arrive asynchronously (loading
 * skeleton first, data a tick later): the carriers-list shape. Regression: the
 * default context menu used to unmount with no data and mount when rows
 * arrived, remounting the whole table region; the virtualizer's layout effect
 * then ran before the new scroll container's ref attached (React commits
 * bottom-up), captured `null`, and rendered an empty window forever. Guarded
 * now on both sides: the menu stands down behaviorally (never structurally),
 * and `useVirtualWindow` re-syncs a diverged scroll element after commit.
 */
describe('grid virtualized fill with async rows', () => {
	type Row = { id: number; name: string }

	/** A row count that the grid windows. */
	const MANY = WINDOW_ABOVE + 50

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
	]

	function AsyncGrid({
		useLoading = true,
		useInfinite = true,
		useWindow = true,
	}: {
		useLoading?: boolean
		useInfinite?: boolean
		/** Whether more rows load than a full render takes, so the grid windows them. */
		useWindow?: boolean
	} = {}) {
		const [rows, setRows] = useState<Row[]>([])
		const [loading, setLoading] = useState(true)

		const length = useWindow ? MANY : 30

		useEffect(() => {
			const timer = setTimeout(() => {
				setRows(
					Array.from({ length }, (_, index) => ({
						id: index + 1,
						name: `Row ${index + 1}`,
					})),
				)
				setLoading(false)
			}, 50)

			return () => clearTimeout(timer)
		}, [length])

		return (
			<div style={{ height: '400px', display: 'flex', flexDirection: 'column' }}>
				<Grid<Row>
					maxHeight="fill"
					pagination={false}
					header={{ position: 'sticky' }}
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					loading={useLoading ? loading : false}
					infiniteScroll={
						useInfinite
							? {
									onLoadMore: () => {},
									hasMore: false,
									stableColumnWidths: true,
									loadingIndicator: true,
								}
							: undefined
					}
					footer={{ rowTotal: true }}
				/>
			</div>
		)
	}

	it.each([
		['with every feature', {}],
		['without the loading skeleton', { useLoading: false }],
		['without infiniteScroll', { useInfinite: false }],
		['without a window (or infinite)', { useWindow: false, useInfinite: false }],
	])('renders the rows once they load, %s', async (_, props) => {
		renderUI(<AsyncGrid {...props} />)

		await waitFor(() => expect(screen.getByText('Row 1')).toBeInTheDocument(), {
			timeout: budget(3000),
		})

		expect(screen.getByText('Row 2')).toBeInTheDocument()
	})

	/** Rows (data or skeleton) in the grid's data `<tbody>`, excluding the window's spacers. */
	const bodyRows = (container: HTMLElement) =>
		container.querySelectorAll('tbody[data-slot="table-body"] tr:not([data-slot="grid-spacer"])')
			.length

	const dataCells = (container: HTMLElement) =>
		container.querySelectorAll('tbody[data-slot="table-body"] td[data-grid-col]').length

	/**
	 * The window is empty for the commit (or commits) before the virtualizer
	 * resolves and measures its scroll element, and for as long as that element
	 * measures zero. The body holds the loading skeleton across those frames rather
	 * than rendering an empty `<tbody>`, which used to leave a headers-only, rowless
	 * table on screen between the skeleton being dropped and the first rows landing.
	 */
	it('holds the loading skeleton until the window has rows', async () => {
		const { container } = renderUI(
			<div style={{ height: '400px', display: 'none' }}>
				<Grid<Row>
					maxHeight="fill"
					pagination={false}
					columns={columns}
					rows={Array.from({ length: MANY }, (_, index) => ({
						id: index + 1,
						name: `Row ${index + 1}`,
					}))}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		// A hidden grid measures zero, so the window stays empty: the skeleton stands
		// in, and no data row is rendered to size or read.
		expect(bodyRows(container)).toBe(1)

		expect(dataCells(container)).toBe(0)

		expect(container.querySelectorAll('[data-slot="placeholder"]').length).toBeGreaterThan(0)

		const wrapper = container.firstElementChild as HTMLElement

		wrapper.style.display = 'block'

		// Revealed, the container measures and the window fills with real rows.
		await waitFor(() => expect(screen.getByText('Row 1')).toBeInTheDocument(), {
			timeout: budget(3000),
		})
	})
})
