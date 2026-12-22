import { describe, expect, it } from 'vitest'
import { GridColumnManager } from '../../../modules/grid/grid-column-manager'
import { GridGroupManager } from '../../../modules/grid/grid-group-manager'
import { frames, present, renderUI, screen } from '../../helpers'

/**
 * The hit areas of the column rows of the group editor on a touch screen. The
 * page matches `(pointer: coarse)`, so each `TouchTarget` takes the floor of
 * 44 px. The rows have no gap, so a hit area stops at the edge of its row.
 */
describe('group editor hit areas on a touch screen (real browser)', () => {
	// An editor with no grips has the move menu beside the pin menu.
	it.each([true, false])(
		'keeps the hit areas of a row, and of two adjacent rows, apart, with reorderable %s',
		async (reorderable) => {
			renderUI(
				<GridGroupManager
					groups={[
						{ id: 'one', title: 'One', columns: ['first', 'last'] },
						{ id: 'two', title: 'Two', columns: [] },
					]}
					onGroupsChange={() => {}}
					columns={[
						{ id: 'first', title: 'First' },
						{ id: 'last', title: 'Last' },
					]}
					matches={() => true}
					hidden={new Set()}
					onToggle={() => {}}
					onPinChange={() => {}}
					order={['first', 'last']}
					onOrderChange={() => {}}
					reorderable={reorderable}
				/>,
			)

			await frames()

			const area = (name: string) =>
				present(
					screen.getByRole('button', { name }).querySelector('[data-slot=touch-target]'),
					`the hit area of ${name}`,
				).getBoundingClientRect()

			expect(area('Move First').bottom).toBeLessThanOrEqual(area('Move Last').top + 0.5)

			expect(area('Move First').right).toBeLessThanOrEqual(area('Pin First').left + 1)
		},
	)
})

/**
 * The hit areas of the move control and the pin control of the column manager on
 * a touch screen. The glyphs are 20 px. The buttons around them reach the 24 px of
 * WCAG 2.5.8, and take no room in the row.
 */
describe('column manager hit areas on a touch screen (real browser)', () => {
	it('gives the move and the pin control of each row at least 24 px, and keeps the rows apart', async () => {
		renderUI(
			<GridColumnManager
				columns={[
					{ id: 'first', title: 'First' },
					{ id: 'last', title: 'Last' },
				]}
				order={['first', 'last']}
				hidden={new Set()}
				onOrderChange={() => {}}
				onHiddenChange={() => {}}
				onPinChange={() => {}}
			/>,
		)

		await frames()

		const button = (name: string) => screen.getByRole('button', { name }).getBoundingClientRect()

		for (const name of ['Move First', 'Pin First', 'Move Last', 'Pin Last']) {
			expect(button(name).width).toBeGreaterThanOrEqual(24)

			expect(button(name).height).toBeGreaterThanOrEqual(24)
		}

		const area = present(
			screen.getByRole('button', { name: 'Pin First' }).querySelector('[data-slot=touch-target]'),
			'the hit area of Pin First',
		).getBoundingClientRect()

		expect(area.bottom).toBeLessThanOrEqual(button('Pin Last').top + 0.5)
	})
})
