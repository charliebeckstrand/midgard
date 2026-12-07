import { describe, expect, it } from 'vitest'
import { Grid } from '../../../modules/grid'
import { renderUI, screen } from '../../helpers'
import { textOverflow } from '../helpers/text-overflow'

/**
 * The title of a column header shrinks and truncates beside the `suffix` of
 * the column, and the suffix stays in the header (`k.head.titleGroup`). Only a
 * real layout shows this: jsdom resolves no flex sizing.
 */
describe('grid column header title beside its suffix (real browser)', () => {
	type Row = { id: number; name: string }

	const longTitle = 'A very long column title that overflows its narrow header'

	const rows: Row[] = [{ id: 1, name: 'Ada' }]

	it.each([
		['a sortable', true],
		['a non-sortable', false],
	])('truncates the title of %s header and keeps the suffix in the header', (_, sortable) => {
		renderUI(
			<Grid
				resizable
				columns={[
					{
						id: 'name',
						title: longTitle,
						suffix: <button type="button">About</button>,
						sortable,
						cell: (row) => row.name,
					},
				]}
				columnSizing={{ value: { name: 80 } }}
				rows={rows}
				getKey={(row) => row.id}
			/>,
		)

		const title = screen.getByText(longTitle)

		expect(textOverflow(title)).toBeGreaterThan(0)

		const suffix = screen.getByRole('button', { name: 'About' })

		expect(screen.getByRole('columnheader')).toContainBox(suffix)

		expect(suffix.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			title.getBoundingClientRect().right,
		)
	})
})
