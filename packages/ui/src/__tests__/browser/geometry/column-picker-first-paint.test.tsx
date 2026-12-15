import { describe, expect, it } from 'vitest'
import { ColumnPicker } from '../../../components/column-picker'
import { act, allBySlot, attach, frames } from '../../helpers'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * The server cannot measure a ColumnPicker, so it renders each column. A
 * container query shows the layout of the width of the picker, so the first
 * paint is the layout that the picker has after hydration: one column in a
 * picker narrower than its levels at their smallest width, and each column
 * else. A row of the first column is open, so the wide layout lists its
 * children in the second column.
 */

type Row = { id: string; children?: Row[] }

const items: Row[] = [
	{ id: 'West', children: [{ id: 'Los Angeles' }, { id: 'Seattle' }] },
	{ id: 'East', children: [{ id: 'Boston' }] },
]

const picker = (
	<ColumnPicker<Row>
		aria-label="Places"
		items={items}
		levels={[{ label: 'Regions' }, { label: 'Cities' }, { label: 'Depots' }]}
		getKey={(row) => row.id}
		getLabel={(row) => row.id}
		getChildren={(row) => row.children}
		getState={() => 'unchecked'}
		onToggle={() => {}}
		onToggleMany={() => {}}
		defaultPath={['West']}
	/>
)

/** The box of each column and row that paints, relative to the container. */
function paintedBoxes(container: HTMLElement): string[] {
	const origin = container.getBoundingClientRect()

	return [
		...allBySlot(container, 'column-picker-column'),
		...allBySlot(container, 'column-picker-row'),
	]
		.map((element) => element.getBoundingClientRect())
		.filter((box) => box.width > 0)
		.map((box) => `${box.left - origin.left},${box.top - origin.top} ${box.width}x${box.height}`)
}

describe('the first paint of a ColumnPicker', () => {
	// Three levels at 176 px take 528 px: 390 px is narrow, 900 px is wide.
	it.each([
		[390, 1],
		[900, 3],
	])('at %i px paints %i columns, as after hydration', async (width, count) => {
		const container = attach(serverMarkup(picker))

		container.style.width = `${width}px`

		const before = paintedBoxes(container)

		const { onRecoverableError } = hydrate(container, picker)

		// The picker measures its width after hydration.
		await act(() => frames(2))

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(paintedBoxes(container)).toEqual(before)

		const columns = allBySlot(container, 'column-picker-column').filter(
			(column) => column.getBoundingClientRect().width > 0,
		)

		expect(columns).toHaveLength(count)
	})
})
