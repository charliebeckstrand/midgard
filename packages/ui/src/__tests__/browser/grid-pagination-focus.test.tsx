import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { renderUI, screen, waitFor } from '../helpers'

/**
 * Pagination keeps focus on a page change (WCAG 2.4.3 / 2.4.7). Activating the
 * control at an extent disables it, and the control keeps the focus: it is
 * `aria-disabled` until the focus leaves it, and then natively disabled
 * (`Button`). Real browser: the drop of the focus from a natively disabled
 * element needs a focus engine.
 */
describe('grid pagination focus (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = Array.from({ length: 12 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
	}))

	const getKey = (row: Row) => row.id

	/**
	 * Renders a grid of 3 pages of 5 rows, in a wrapper of `width` when a case gives one.
	 *
	 * @returns A user that drives the grid.
	 */
	function renderPager(width?: number) {
		const user = userEvent.setup()

		const grid = (
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 5 } }}
			/>
		)

		renderUI(width === undefined ? grid : <div style={{ width }}>{grid}</div>)

		return user
	}

	/**
	 * The focused control, its `aria-disabled`, and its native `disabled`, as one
	 * value, so a failure names where the focus went.
	 */
	function focusReport() {
		const active = document.activeElement

		return {
			label: active?.getAttribute('aria-label') ?? active?.tagName.toLowerCase() ?? 'nothing',
			ariaDisabled: active?.getAttribute('aria-disabled') ?? null,
			disabled: active instanceof HTMLButtonElement && active.disabled,
		}
	}

	it.each([
		['a wide footer', 800],
		['a narrow footer', 360],
	])('keeps focus on Next when it disables at the last page, in %s', async (_, width) => {
		const user = renderPager(width)

		// 12 rows / 5 per page = 3 pages. Advance to the last, where Next disables.
		await user.click(screen.getByRole('button', { name: 'Next page' }))

		await user.click(screen.getByRole('button', { name: 'Next page' }))

		await waitFor(() =>
			expect(focusReport()).toEqual({ label: 'Next page', ariaDisabled: 'true', disabled: false }),
		)
	})

	it('keeps focus on Previous when it disables at the first page', async () => {
		const user = renderPager(360)

		await user.click(screen.getByRole('button', { name: 'Next page' }))

		await user.click(screen.getByRole('button', { name: 'Previous page' }))

		await waitFor(() =>
			expect(focusReport()).toEqual({
				label: 'Previous page',
				ariaDisabled: 'true',
				disabled: false,
			}),
		)
	})

	it('disables Next natively when the focus leaves it', async () => {
		const user = renderPager(360)

		await user.click(screen.getByRole('button', { name: 'Next page' }))

		await user.click(screen.getByRole('button', { name: 'Next page' }))

		await user.tab({ shift: true })

		const next = screen.getByRole('button', { name: 'Next page' })

		await waitFor(() => expect(next).toBeDisabled())

		expect(next).not.toHaveAttribute('aria-disabled')
	})

	it('keeps focus on Next while it stays enabled mid-range', async () => {
		const user = renderPager()

		// Page 1 -> 2: Next is still enabled, so focus stays on it rather than jumping.
		await user.click(screen.getByRole('button', { name: 'Next page' }))

		await waitFor(() =>
			expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next page' })),
		)
	})
})
