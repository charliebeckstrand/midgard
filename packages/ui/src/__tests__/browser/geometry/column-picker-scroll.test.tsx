import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { ColumnPicker } from '../../../components/column-picker'
import { frames, getSlot, renderUI } from '../../helpers'

/**
 * A wheel over a column of a ColumnPicker scrolls the column while the column
 * can scroll, and then scrolls the page. A column with no overflow, or a column
 * at its end, does not stop the wheel, so the page under the picker scrolls.
 */

type Row = { id: string }

const rows = (count: number): Row[] =>
	Array.from({ length: count }, (_, i) => ({ id: `Row ${i + 1}` }))

function renderInBox(items: Row[]) {
	// The box is taller than the picker (`h-128`). Thus the wheel does not first scroll the box to show the list.
	const { container } = renderUI(
		<div data-testid="box" style={{ height: 700, overflowY: 'auto' }}>
			<ColumnPicker<Row>
				aria-label="Places"
				items={items}
				levels={[{ label: 'Regions' }]}
				getKey={(row) => row.id}
				getLabel={(row) => row.id}
				getChildren={() => undefined}
				getState={() => 'unchecked'}
				onToggle={() => {}}
				onToggleMany={() => {}}
			/>
			<div style={{ height: 2000 }} />
		</div>,
	)

	const box = container.querySelector<HTMLElement>('[data-testid="box"]')

	if (!box) throw new Error('The box did not render.')

	return { box, list: getSlot(container, 'column-picker-list') }
}

describe('a wheel over a ColumnPicker column (real browser)', () => {
	it('scrolls the page when the column has no overflow', async () => {
		const { box, list } = renderInBox(rows(2))

		await frames()

		expect(list.scrollHeight).toBeLessThanOrEqual(list.clientHeight)

		await userEvent.wheel(list, { delta: { y: 300 } })

		await frames()

		expect(box.scrollTop).toBeGreaterThan(0)
	})

	it('scrolls the column, and not the page, while the column can scroll', async () => {
		const { box, list } = renderInBox(rows(100))

		await frames()

		expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)

		await userEvent.wheel(list, { delta: { y: 100 } })

		await frames()

		expect(list.scrollTop).toBeGreaterThan(0)

		expect(box.scrollTop).toBe(0)
	})

	it('scrolls the page when the column is at its end', async () => {
		const { box, list } = renderInBox(rows(100))

		await frames()

		list.scrollTo(0, list.scrollHeight)

		await frames()

		await userEvent.wheel(list, { delta: { y: 300 } })

		await frames()

		expect(box.scrollTop).toBeGreaterThan(0)
	})
})
