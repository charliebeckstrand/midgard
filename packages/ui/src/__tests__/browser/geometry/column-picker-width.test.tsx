import { describe, expect, it } from 'vitest'
import { ColumnPicker } from '../../../components/column-picker'
import { getSlot, renderUI, screen, setupUser } from '../../helpers'

/**
 * A ColumnPicker in a box that sizes to its content takes the width of the
 * wide layout: each level at the smallest width of a column, and the border.
 * Its content does not size it, so a long label in the next column does not
 * make the picker wider.
 */

type Row = { id: string; children?: Row[] }

const items: Row[] = [
	{ id: 'West', children: [{ id: 'A city with a name that is much longer than the column' }] },
	{ id: 'East', children: [{ id: 'Boston' }] },
]

describe('the width of a ColumnPicker that sizes to its content', () => {
	it('is the wide width, and does not change when a row opens', async () => {
		const user = setupUser()

		const picker = getSlot(
			renderUI(
				<div style={{ width: 'max-content' }}>
					<ColumnPicker<Row>
						aria-label="Places"
						items={items}
						levels={[{ label: 'Regions' }, { label: 'Cities' }]}
						getKey={(row) => row.id}
						getLabel={(row) => row.id}
						getChildren={(row) => row.children}
						getState={() => 'unchecked'}
						onToggle={() => {}}
						onToggleMany={() => {}}
					/>
				</div>,
			).container,
			'column-picker',
		)

		const before = picker.getBoundingClientRect().width

		expect(before).toBe(2 * 176 + 2)

		await user.click(screen.getByRole('button', { name: 'West' }))

		await screen.findByRole('checkbox', {
			name: 'A city with a name that is much longer than the column',
		})

		expect(picker.getBoundingClientRect().width).toBe(before)
	})
})
