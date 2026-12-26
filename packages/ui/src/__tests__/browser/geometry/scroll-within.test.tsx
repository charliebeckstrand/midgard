import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import type { ScrollWithinOptions } from '../../../utilities/scroll-within'
import { scrollWithin } from '../../../utilities/scroll-within'
import { present, renderUI, screen, waitFor } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * `scrollWithin` computes an offset and hands it to `scrollTo`. Its unit suite
 * pins that arithmetic against geometry written by hand, with `scrollTo` itself
 * a spy, so it reads the number the function asked for and stops there. What it
 * cannot say is whether that number puts the node where the caller meant.
 * These cases close the loop: a real scroller, a real scroll, and the node's
 * own box measured against the scroller's afterwards.
 */

/** A scroller that overflows both ways, with the target well inside it. */
function Probe({ options }: { options: ScrollWithinOptions }) {
	const target = useRef<HTMLDivElement>(null)

	return (
		<div>
			{/* Outside the scroller, so clicking it cannot scroll anything itself. */}
			<button type="button" data-testid="go" onClick={() => scrollWithin(target.current, options)}>
				go
			</button>

			<div data-testid="scroller" style={{ height: 100, width: 200, overflow: 'auto' }}>
				<div style={{ height: 300, width: 600 }} />

				<div ref={target} data-testid="target" style={{ height: 40, width: 60, marginLeft: 400 }} />

				<div style={{ height: 500, width: 600 }} />
			</div>
		</div>
	)
}

describe('scrollWithin against a real scroller', () => {
	/** Mounts the probe for one set of options and returns the pieces each case reads. */
	function mounted(options: ScrollWithinOptions) {
		renderUI(<Probe options={options} />)

		return {
			scroller: present(screen.getByTestId('scroller'), 'the scroller'),
			target: present(screen.getByTestId('target'), 'the target'),
			go: () => screen.getByTestId('go').click(),
		}
	}

	it('brings the target top to the scroller top for block start', async () => {
		const { scroller, target, go } = mounted({ block: 'start' })

		go()

		await waitFor(() =>
			expect(target.getBoundingClientRect().top).toBeNear(
				scroller.getBoundingClientRect().top,
				HALF_PIXEL,
			),
		)
	})

	it('centers the target in the scroller for block center', async () => {
		const { scroller, target, go } = mounted({ block: 'center' })

		go()

		await waitFor(() => {
			expect(getCenter(target).y).toBeNear(getCenter(scroller).y, HALF_PIXEL)
		})
	})

	it('brings the target bottom to the scroller bottom for block end', async () => {
		const { scroller, target, go } = mounted({ block: 'end' })

		go()

		await waitFor(() =>
			expect(target.getBoundingClientRect().bottom).toBeNear(
				scroller.getBoundingClientRect().bottom,
				HALF_PIXEL,
			),
		)
	})

	it('leaves an already visible target alone under nearest', async () => {
		const { scroller, target, go } = mounted({ block: 'nearest' })

		// Put the target in view by hand, so `nearest` has nothing to do.
		scroller.scrollTop = 300

		await waitFor(() =>
			expect(target.getBoundingClientRect().top).toBeNear(
				scroller.getBoundingClientRect().top,
				HALF_PIXEL,
			),
		)

		const settled = scroller.scrollTop

		go()

		await waitFor(() => expect(scroller.scrollTop).toBeNear(settled, HALF_PIXEL))
	})

	it('reveals the target on the inline axis when inline is requested', async () => {
		const { scroller, target, go } = mounted({ block: 'start', inline: 'start' })

		expect(scroller.scrollLeft).toBe(0)

		go()

		await waitFor(() =>
			expect(target.getBoundingClientRect().left).toBeNear(
				scroller.getBoundingClientRect().left,
				HALF_PIXEL,
			),
		)

		expect(scroller.scrollLeft).toBeGreaterThan(0)
	})

	it('adds the scroll margin of the target, as native scrollIntoView does', async () => {
		const { scroller, target, go } = mounted({ block: 'start', inline: 'start' })

		target.style.scrollMargin = '8px'

		go()

		await waitFor(() =>
			expect(target.getBoundingClientRect().left).toBeNear(
				scroller.getBoundingClientRect().left + 8,
				HALF_PIXEL,
			),
		)

		expect(target.getBoundingClientRect().top).toBeNear(
			scroller.getBoundingClientRect().top + 8,
			HALF_PIXEL,
		)
	})

	it.each(['start', 'end'] as const)(
		'keeps the scroll padding of the scroller clear on each axis for %s, with clearPadding',
		async (alignment) => {
			const { scroller, target, go } = mounted({
				block: alignment,
				inline: alignment,
				clearPadding: true,
			})

			scroller.style.scrollPadding = '6px 7px 8px 9px'

			go()

			const room = scroller.getBoundingClientRect()

			// The scrollbars take no room, or their room is not in the client box.
			const edges = {
				start: { x: room.left + 9, y: room.top + 6 },
				end: { x: room.left + scroller.clientWidth - 7, y: room.top + scroller.clientHeight - 8 },
			}[alignment]

			await waitFor(() => {
				const box = target.getBoundingClientRect()

				expect(alignment === 'start' ? box.left : box.right).toBeNear(edges.x, HALF_PIXEL)

				expect(alignment === 'start' ? box.top : box.bottom).toBeNear(edges.y, HALF_PIXEL)
			})
		},
	)

	// A scroll fade sets the padding, and a tab under the fade must stay under the pointer.
	it('ignores the scroll padding of the scroller by default', async () => {
		const { scroller, target, go } = mounted({ block: 'start' })

		scroller.style.scrollPadding = '6px'

		go()

		await waitFor(() =>
			expect(target.getBoundingClientRect().top).toBeNear(
				scroller.getBoundingClientRect().top,
				HALF_PIXEL,
			),
		)
	})

	it('passes a nearer box that overflows only on the inline axis, with no inline option', async () => {
		renderUI(
			<div data-testid="scroller" style={{ height: 100, overflow: 'auto' }}>
				<div style={{ height: 300 }} />

				<div style={{ width: 200, overflowX: 'auto' }}>
					<div data-testid="target" style={{ height: 40, width: 600 }} />
				</div>

				<div style={{ height: 300 }} />
			</div>,
		)

		const scroller = present(screen.getByTestId('scroller'), 'the scroller')

		const target = present(screen.getByTestId('target'), 'the target')

		scrollWithin(target, { block: 'start' })

		await waitFor(() =>
			expect(target.getBoundingClientRect().top).toBeNear(
				scroller.getBoundingClientRect().top,
				HALF_PIXEL,
			),
		)
	})
})
