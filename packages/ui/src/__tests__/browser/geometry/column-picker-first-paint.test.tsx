import { describe, expect, it } from 'vitest'
import { ColumnPicker } from '../../../components/column-picker'
import { act, allBySlot, attach, frames, getSlot, present } from '../../helpers'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * The server cannot measure a ColumnPicker, so it renders each column. A
 * container query shows the layout of the width of the picker. So the first
 * paint is the layout that the picker has after hydration. A picker that is
 * narrower than its levels at their smallest width shows one column, and a
 * wider picker shows each column. A row of the first column is open, so the
 * wide layout lists its children in the second column.
 */

type Row = { id: string; children?: Row[] }

const items: Row[] = [
	{ id: 'West', children: [{ id: 'Los Angeles' }, { id: 'Seattle' }] },
	{ id: 'East', children: [{ id: 'Boston' }] },
]

/** The default `rowHeight` of a ColumnPicker, in px. */
const ROW_HEIGHT = 38

const props = {
	'aria-label': 'Places',
	items,
	levels: [{ label: 'Regions' }, { label: 'Cities' }, { label: 'Depots' }],
	getKey: (row: Row) => row.id,
	getLabel: (row: Row) => row.id,
	getChildren: (row: Row) => row.children,
	getState: () => 'unchecked' as const,
	onToggle: () => {},
	onToggleMany: () => {},
}

const picker = <ColumnPicker<Row> {...props} defaultPath={['West']} />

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

		for (const row of allBySlot(container, 'column-picker-row').slice(0, 2))
			expect(row.getBoundingClientRect().height).toBe(ROW_HEIGHT)
	})

	// The narrow layout marks no open row, because the column that it opens is not on screen.
	it.each([
		[390, 'none', '400'],
		[900, 'block', '600'],
	])(
		'at %i px paints the open row with the mark and the label weight that it has after hydration',
		async (width, display, weight) => {
			const container = attach(serverMarkup(picker))

			container.style.width = `${width}px`

			const label = () =>
				present(
					getSlot(container, 'column-picker-row').querySelector('button'),
					'the label of the open row',
				)

			const mark = getSlot(container, 'column-picker-row').querySelector<HTMLElement>(
				'[data-slot=mark]',
			)

			expect(mark && getComputedStyle(mark).display).toBe(display)

			expect(getComputedStyle(label()).fontWeight).toBe(weight)

			hydrate(container, picker)

			await act(() => frames(2))

			expect(getComputedStyle(label()).fontWeight).toBe(weight)
		},
	)

	it('measures the width that the query reads, inside the padding of the picker', async () => {
		// The content box is 520 px, under the 528 px of three levels; the padding box is 540 px.
		const padded = <ColumnPicker<Row> {...props} style={{ width: 542, paddingInline: 10 }} />

		const container = attach(serverMarkup(padded))

		hydrate(container, padded)

		await act(() => frames(2))

		expect(getSlot(container, 'column-picker')).toHaveAttribute('data-narrow')

		expect(allBySlot(container, 'column-picker-column')).toHaveLength(1)
	})

	it('paints each skeleton row of a column that loads at the row height', () => {
		const container = attach(serverMarkup(<ColumnPicker<Row> {...props} loading />))

		const skeletons = allBySlot(container, 'column-picker-skeleton')

		expect(skeletons.length).toBeGreaterThan(0)

		for (const skeleton of skeletons)
			expect(skeleton.getBoundingClientRect().height).toBe(ROW_HEIGHT)
	})
})
