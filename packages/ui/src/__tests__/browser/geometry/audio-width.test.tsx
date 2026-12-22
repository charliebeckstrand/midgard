import { describe, expect, it } from 'vitest'
import { Audio } from '../../../components/audio'
import { present, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { stubWebAudio } from '../../helpers/stub-web-audio'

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

	it('keeps the message of a failed load on one line where the row has the room', async () => {
		stubWebAudio(90).failFetch(404)

		renderUI(
			<div style={{ width: '400px' }}>
				<Audio src="/missing.m4a" />
			</div>,
		)

		const message = await screen.findByRole('alert')

		const range = document.createRange()

		range.selectNodeContents(message)

		// One box for each line of the text.
		expect(range.getClientRects()).toHaveLength(1)
	})

	it('gives the seek bar the room between the button and the time', () => {
		renderUI(
			<div style={{ width: '600px' }}>
				<Audio />
			</div>,
		)

		const row = screen.getByRole('group', { name: 'Audio player' })

		const seek = present(
			screen.getByRole('slider', { name: 'Seek' }).closest('[data-slot="slider"]'),
			'seek bar',
		)

		const play = screen.getByRole('button', { name: 'Play' })

		const time = present(row.lastElementChild, 'time')

		const gap = Number.parseFloat(getComputedStyle(row).columnGap)

		// The seek bar starts and ends one gap from its neighbors, so it takes each
		// pixel that is left.
		expect(
			time.getBoundingClientRect().left - seek.getBoundingClientRect().right,
		).toBeLessThanOrEqual(gap + HALF_PIXEL)

		expect(
			seek.getBoundingClientRect().left - play.getBoundingClientRect().right,
		).toBeLessThanOrEqual(gap + HALF_PIXEL)

		expect(seek.getBoundingClientRect().width).toBeGreaterThan(400)
	})
})
