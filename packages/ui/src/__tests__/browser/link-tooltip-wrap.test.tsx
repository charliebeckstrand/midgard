import { describe, expect, it } from 'vitest'
import { Link } from '../../components/link'
import { renderUI, screen } from '../helpers'

/**
 * A link with a tooltip in running text wraps across lines, as a link with no tooltip does.
 *
 * The tooltip trigger slot puts `inline-flex` ahead of the class of its child. The Link set no
 * display, so a link with a tooltip became one atomic box. It did not wrap, and it went to the
 * next line or out of a narrow column.
 *
 * Rides the real browser because the claim is a layout one: jsdom lays out no line boxes.
 */
describe('a link with a tooltip in running text (real browser)', () => {
	it('wraps across lines in a narrow column', () => {
		renderUI(
			<p style={{ width: '12ch' }}>
				Read the{' '}
				<Link href="/terms" underline tooltip="Updated May 1">
					full terms of service
				</Link>{' '}
				before you sign.
			</p>,
		)

		const link = screen.getByRole('link', { name: 'full terms of service' })

		expect(getComputedStyle(link).display).toBe('inline')

		expect(link.getClientRects().length).toBeGreaterThan(1)
	})
})
