import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { GridGroupManager } from '../../../modules/grid/grid-group-manager'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * The place of the pin menu of the group editor, against the real floating
 * engine. The button is at the end of its row, so the menu opens from the end
 * edge of the button, over the row.
 */
describe('group editor pin menu placement (real browser)', () => {
	it('opens the pin menu from the end edge of its button', async () => {
		// The page has room for the menu on the two sides of the button.
		renderUI(
			<div style={{ width: 215 }}>
				<GridGroupManager
					groups={[{ id: 'one', title: 'One', columns: ['last'] }]}
					onGroupsChange={() => {}}
					columns={[{ id: 'last', title: 'Last' }]}
					matches={() => true}
					hidden={new Set()}
					onToggle={() => {}}
					onPinChange={() => {}}
					order={['last']}
					onOrderChange={() => {}}
					reorderable
				/>
			</div>,
		)

		const button = screen.getByRole('button', { name: 'Pin Last' })

		await userEvent.click(button)

		const menu = await screen.findByRole('menu')

		await waitFor(() =>
			expect(
				Math.abs(menu.getBoundingClientRect().right - button.getBoundingClientRect().right),
			).toBeLessThanOrEqual(1),
		)
	})
})
