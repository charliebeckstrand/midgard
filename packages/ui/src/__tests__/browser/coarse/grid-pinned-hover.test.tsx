import { describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import { Table, TableBody, TableCell, TableRow } from '../../../components/table'
import { frames, renderUI, screen } from '../../helpers'

/**
 * The hover wash of a striped row on a touch screen (real paint). The page
 * matches `(hover: none)`, so a tap leaves the row in `:hover` but the hover
 * washes do not apply: the tapped striped row keeps its stripe and gets no
 * stronger wash until the next tap. The mouse half is in
 * `geometry/grid-pinned-hover.test.tsx`.
 */
describe('table row wash on a touch screen (real browser)', () => {
	it('keeps the stripe on a tapped striped row', async () => {
		renderUI(
			<Table striped="odd" hover>
				<TableBody>
					<TableRow>
						<TableCell>Ada</TableCell>
					</TableRow>
					<TableRow>
						<TableCell>Bo</TableCell>
					</TableRow>
				</TableBody>
			</Table>,
		)

		await frames()

		const cell = screen.getByText('Ada')

		const stripe = getComputedStyle(cell).backgroundImage

		expect(stripe).not.toBe('none')

		cell.dataset.testTap = ''

		await commands.tapPointer('[data-test-tap]')

		await frames()

		expect(getComputedStyle(cell).backgroundImage).toBe(stripe)
	})
})
