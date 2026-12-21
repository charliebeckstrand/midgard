import { describe, expect, it } from 'vitest'
import { Audio } from '../../../components/audio'
import { renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

// The least width of the seek bar, in rem (`min-w-32`).
const SEEK_MIN_REM = 8

/**
 * The seek bar of an Audio keeps a minimum width in a host that fits its
 * content. The frame of a docs example is such a host. Before, the seek bar
 * collapsed in WebKit, and its thumb covered the time.
 */
describe('audio width (real browser)', () => {
	it('keeps the seek bar at its minimum width in a host that fits its content', () => {
		renderUI(
			<div style={{ width: 'max-content', maxWidth: '100%' }}>
				<Audio />
			</div>,
		)

		const seek = screen.getByRole('slider', { name: 'Seek' })

		const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)

		expect(seek.getBoundingClientRect().width).toBeGreaterThanOrEqual(
			SEEK_MIN_REM * rem - HALF_PIXEL,
		)
	})
})
