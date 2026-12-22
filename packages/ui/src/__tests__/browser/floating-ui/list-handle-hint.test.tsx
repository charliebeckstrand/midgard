import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { List, ListItem, ListLabel } from '../../../components/list'
import { getSlot, renderUI, screen } from '../../helpers'
import { tooltipAfterHover } from '../helpers/tooltip'

/**
 * The tooltip of the handle of a list row and the truncation reveal of the row
 * open on the same hover, at the same place. Only one of them shows. It runs
 * against the real layout, because the label must truncate.
 */
describe('the tooltip of a list handle (real browser)', () => {
	const HINT = 'Drag to move, press for options'

	const items = [
		{ id: 'a', label: 'Write the release notes of the next version' },
		{ id: 'b', label: 'Test' },
	]

	const hoverHandle = async (width: number) => {
		const { container } = renderUI(
			<div style={{ width }}>
				<List items={items} getKey={(item) => item.id} onReorder={() => {}}>
					{(item) => (
						<ListItem>
							<ListLabel>{item.label}</ListLabel>
						</ListItem>
					)}
				</List>
			</div>,
		)

		await userEvent.hover(getSlot(container, 'list-handle'))

		await tooltipAfterHover()

		return screen.queryAllByRole('tooltip').map((tip) => tip.textContent)
	}

	it('names the two uses of the handle in a row that fits', async () => {
		expect(await hoverHandle(400)).toEqual([HINT])
	})

	it('gives way to the whole text of a row that truncates', async () => {
		expect(await hoverHandle(150)).toEqual([items[0]?.label])
	})
})
