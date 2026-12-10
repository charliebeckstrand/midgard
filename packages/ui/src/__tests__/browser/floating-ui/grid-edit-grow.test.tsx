import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { GridColumn, GridProps } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { WINDOW_ABOVE } from '../../../primitives/virtual/virtual-policy'
import { LocaleProvider } from '../../../providers/locale'
import { getSlot, present, renderUI, waitFor } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'
import { gridCell } from '../../helpers/grid-cells'

/**
 * The focused text editor of a narrow cell grows past the cell as the user
 * types, on the real floating engine. It covers the cell from its start edge,
 * so the text stays where it was, and it grows toward the inline end. At the
 * end edge of the scroll area it moves toward the start. It paints above the
 * pinned cells and under the sticky head, and it stays on its cell through a
 * scroll, in a virtualized grid and in a nested grid.
 */
beforeAll(() => page.viewport(1280, 900))

type Row = { id: number; name: string; email: string; role: string }

const rows: Row[] = Array.from({ length: 30 }, (_, index) => ({
	id: index + 1,
	name: `Person ${index + 1}`,
	email: `p${index + 1}@ex.co`,
	role: 'Developer',
}))

/** A row count that the grid windows. */
const manyRows: Row[] = Array.from({ length: WINDOW_ABOVE + 1 }, (_, index) => ({
	id: index + 1,
	name: `Person ${index + 1}`,
	email: `p${index + 1}@ex.co`,
	role: 'Developer',
}))

/** The text that the tests type: wider than each cell, narrower than 28rem. */
const LONG = '.with-a-much-much-longer-domain'

const columns = (extra: Partial<Record<keyof Row, Partial<GridColumn<Row>>>> = {}) =>
	(['name', 'email', 'role'] as const).map(
		(field): GridColumn<Row> => ({
			id: field,
			title: field,
			field,
			width: '160px',
			cell: (row) => row[field],
			...extra[field],
		}),
	)

const editorSlot = (cell: HTMLElement) => getSlot(cell, 'grid-edit-slot')

/**
 * Opens the editor of `cell` under a cell-scoped session, and adds `text` to the
 * end of its value in one input.
 *
 * Each case that calls it reads the value of the editor, not the keys that give
 * the value. A typed key is a round trip to the browser, and a long text took
 * more than a second. The first case types its text, so the file still proves
 * the growth as the user types.
 */
const openAndFill = vi.defineHelper(async (cell: HTMLElement, text: string) => {
	await userEvent.dblClick(cell)

	const input = await waitFor(() =>
		present<HTMLInputElement>(cell.querySelector('input'), 'the edit input'),
	)

	await waitFor(() => expect(document.activeElement).toBe(input))

	await userEvent.fill(input, `${input.value}${text}`)

	const slot = editorSlot(cell)

	await waitFor(() => expect(slot).toHaveAttribute('data-grown'))

	return { input, slot }
})

const cellScope = { session: 'managed', scope: 'cell', onCommit: () => {} } as const

/**
 * Renders the grid in a box of `width`, with a cell-scoped session unless `props` sets another.
 *
 * @param props - The props that replace the defaults of the grid.
 * @param options - The width of the box, and the direction of a locale scope around it.
 * @returns The render result.
 */
function renderGrid(
	props: Partial<GridProps<Row>> = {},
	{ width = 900, dir }: { width?: number; dir?: 'rtl' } = {},
) {
	const grid = (
		<div style={{ width, marginInline: dir ? 'auto' : undefined }}>
			<Grid
				columns={columns()}
				rows={rows}
				getKey={(row) => row.id}
				editable={cellScope}
				{...props}
			/>
		</div>
	)

	return renderUI(dir ? <LocaleProvider dir={dir}>{grid}</LocaleProvider> : grid)
}

describe('grid editor grow (real floating engine)', () => {
	it('grows toward the inline end as the user types, and keeps the place of the text', async () => {
		const { container } = renderGrid()

		const cell = gridCell(container, 'email')

		const rowHeight = present(cell.closest('tr'), 'the row').getBoundingClientRect().height

		await userEvent.dblClick(cell)

		const input = await waitFor(() =>
			present<HTMLInputElement>(cell.querySelector('input'), 'the edit input'),
		)

		// The value fits, so the editor stays in the cell.
		expect(editorSlot(cell)).not.toHaveAttribute('data-grown')

		const textStart = input.getBoundingClientRect().left

		await userEvent.keyboard(`{End}${LONG}`)

		const slot = editorSlot(cell)

		await waitFor(() => expect(slot.getBoundingClientRect().width).toBeGreaterThan(300))

		const box = slot.getBoundingClientRect()

		const cellBox = cell.getBoundingClientRect()

		expect(box.left).toBeNear(cellBox.left, PIXEL)

		expect(box.top).toBeNear(cellBox.top, PIXEL)

		expect(box.height).toBeNear(cellBox.height, PIXEL)

		expect(input.getBoundingClientRect().left).toBeNear(textStart, PIXEL)

		// The input shows the whole value, so it does not scroll.
		expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)

		expect(present(cell.closest('tr'), 'the row').getBoundingClientRect().height).toBeNear(
			rowHeight,
			PIXEL,
		)
	})

	it('keeps the widest value of a column that fits its content in the cell', async () => {
		// The browser sizes each column to its widest value, so that editor has no
		// space to spare.
		const { container } = renderGrid({
			width: 'fit',
			columns: columns().map(({ width: _, ...column }) => column),
			rows: [
				{ id: 1, name: 'Ann', email: 'a@ex.co', role: 'Developer' },
				{ id: 2, name: 'Bo', email: 'arlene.mccoy@example.com', role: 'Designer' },
			],
		})

		const cell = gridCell(container, 'email', 1)

		await userEvent.dblClick(cell)

		const input = await waitFor(() =>
			present<HTMLInputElement>(cell.querySelector('input'), 'the edit input'),
		)

		await waitFor(() => expect(document.activeElement).toBe(input))

		const slot = editorSlot(cell)

		const save = page.getByRole('button', { name: /^Save / }).element()

		const settleRight = save.getBoundingClientRect().right

		// The value fits, so the editor does not grow, and the settle pair stays
		// where it is as focus leaves.
		expect(slot).not.toHaveAttribute('data-grown')

		expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)

		input.blur()

		expect(save.getBoundingClientRect().right).toBeNear(settleRight, PIXEL)

		// A value that is wider than the cell grows the editor.
		input.focus()

		await userEvent.keyboard('{End}x')

		await waitFor(() => expect(slot).toHaveAttribute('data-grown'))

		expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
	})

	it('measures the figures of a value as the editor shows them', async () => {
		const { container } = renderGrid()

		// The grid sets tabular figures. A `1` is then wider than its proportional
		// form, so a measure of proportional figures leaves the field too narrow.
		const { input } = await openAndFill(gridCell(container, 'email'), '1'.repeat(30))

		await waitFor(() => expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth))
	})

	it('caps the width at 28rem', async () => {
		const { container } = renderGrid()

		const { slot } = await openAndFill(gridCell(container, 'email'), LONG.repeat(4))

		await waitFor(() => expect(slot.getBoundingClientRect().width).toBeNear(28 * 16, PIXEL))
	})

	it('goes back into the cell as focus leaves the editor', async () => {
		const { container } = renderGrid({ editable: { rows: new Set([1]), onCommit: () => {} } })

		const email = gridCell(container, 'email')

		await userEvent.click(present(email.querySelector('input'), 'the email editor'))

		await userEvent.keyboard(`{End}${LONG}`)

		const slot = editorSlot(email)

		await waitFor(() => expect(slot).toHaveAttribute('data-grown'))

		await userEvent.click(present(gridCell(container, 'name').querySelector('input'), 'name'))

		await waitFor(() => expect(slot).not.toHaveAttribute('data-grown'))

		expect(slot.style.width).toBe('')

		expect(slot.getBoundingClientRect().right).toBeLessThanOrEqual(
			email.getBoundingClientRect().right + PIXEL,
		)
	})

	it('goes back into the cell as Escape reverts a long value', async () => {
		const { container } = renderGrid({ editable: { rows: new Set([1]), onCommit: () => {} } })

		const email = gridCell(container, 'email')

		const input = present<HTMLInputElement>(email.querySelector('input'), 'the email editor')

		await userEvent.click(input)

		await userEvent.keyboard(`{End}${LONG}`)

		const slot = editorSlot(email)

		await waitFor(() => expect(slot).toHaveAttribute('data-grown'))

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(input.value).toBe('p1@ex.co'))

		expect(document.activeElement).toBe(input)

		await waitFor(() => expect(slot).not.toHaveAttribute('data-grown'))
	})

	it('moves toward the start at the end edge of the scroll area', async () => {
		const { container } = renderGrid({}, { width: 600 })

		const cell = gridCell(container, 'role')

		const { slot } = await openAndFill(cell, LONG)

		const scroller = present(cell.closest('table')?.parentElement, 'the scroll area')

		await waitFor(() =>
			expect(slot.getBoundingClientRect().left).toBeLessThan(cell.getBoundingClientRect().left),
		)

		expect(slot.getBoundingClientRect().right).toBeLessThanOrEqual(
			scroller.getBoundingClientRect().right + PIXEL,
		)
	})

	it('grows toward the left in a right-to-left grid', async () => {
		const { container } = renderGrid({}, { dir: 'rtl' })

		const cell = gridCell(container, 'email')

		const { slot } = await openAndFill(cell, LONG)

		await waitFor(() =>
			expect(slot.getBoundingClientRect().right).toBeNear(
				cell.getBoundingClientRect().right,
				PIXEL,
			),
		)

		expect(slot.getBoundingClientRect().left).toBeLessThan(cell.getBoundingClientRect().left)
	})

	it('paints above a pinned cell', async () => {
		const { container } = renderGrid({ columns: columns({ role: { pinned: 'right' } }) })

		const cell = gridCell(container, 'email')

		const { slot } = await openAndFill(cell, LONG.repeat(2))

		const pinned = gridCell(container, 'role')

		const pinnedBox = pinned.getBoundingClientRect()

		await waitFor(() =>
			expect(slot.getBoundingClientRect().right).toBeGreaterThan(pinnedBox.left + 20),
		)

		const hit = document.elementFromPoint(pinnedBox.left + 10, pinnedBox.top + pinnedBox.height / 2)

		expect(slot.contains(hit)).toBe(true)
	})

	it('paints under the sticky head, and stays on its cell through a scroll', async () => {
		const { container } = renderGrid({ header: { position: 'sticky' }, maxHeight: '240px' })

		const cell = gridCell(container, 'email', 2)

		const { slot } = await openAndFill(cell, LONG)

		const scroller = present(cell.closest('table')?.parentElement, 'the scroll area')

		const head = present(container.querySelector<HTMLElement>('thead th'), 'a head cell')

		// The row of the editor goes under the head.
		scroller.scrollTop = cell.getBoundingClientRect().top - head.getBoundingClientRect().top - 10

		await waitFor(() =>
			expect(slot.getBoundingClientRect().top).toBeNear(cell.getBoundingClientRect().top, PIXEL),
		)

		const headBox = head.getBoundingClientRect()

		const x = cell.getBoundingClientRect().left + 20

		expect(document.elementFromPoint(x, headBox.bottom - 2)?.closest('thead')).not.toBeNull()
	})

	it('stays on its cell through a scroll of a virtualized grid', async () => {
		const { container } = renderGrid({ rows: manyRows, maxHeight: '300px' })

		const cell = gridCell(container, 'email', 3)

		const { slot } = await openAndFill(cell, LONG)

		const scroller = present(cell.closest('table')?.parentElement, 'the scroll area')

		scroller.scrollTop = 60

		await waitFor(() =>
			expect(slot.getBoundingClientRect().top).toBeNear(cell.getBoundingClientRect().top, PIXEL),
		)

		expect(slot.getBoundingClientRect().left).toBeNear(cell.getBoundingClientRect().left, PIXEL)
	})

	it('grows the editor of a nested grid over its own cell', async () => {
		type Outer = { id: number; team: string }

		const { container } = renderUI(
			<div style={{ width: 900 }}>
				<Grid<Outer>
					columns={[
						{ id: 'expand', expander: true },
						{ id: 'team', title: 'Team', cell: (row) => row.team },
					]}
					rows={[{ id: 1, team: 'Core' }]}
					getKey={(row) => row.id}
					expandable={{
						defaultValue: new Set([1]),
						render: () => (
							<Grid
								columns={columns()}
								rows={rows.slice(0, 2)}
								getKey={(row) => row.id}
								editable={cellScope}
							/>
						),
					}}
				/>
			</div>,
		)

		const cell = gridCell(container, 'email')

		const { slot } = await openAndFill(cell, LONG)

		await waitFor(() =>
			expect(slot.getBoundingClientRect().width).toBeGreaterThan(
				cell.getBoundingClientRect().width,
			),
		)

		expect(slot.getBoundingClientRect().left).toBeNear(cell.getBoundingClientRect().left, PIXEL)

		expect(slot.getBoundingClientRect().top).toBeNear(cell.getBoundingClientRect().top, PIXEL)
	})
})
