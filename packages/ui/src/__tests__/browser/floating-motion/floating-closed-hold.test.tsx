import type { Placement } from '@floating-ui/react'
import { describe, expect, it } from 'vitest'
import { useFloatingPanel } from '../../../primitives/floating/use-floating-panel'
import { frames, renderUI, screen, waitFor } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A closed panel that is still mounted, as in its exit animation, holds its
 * shape, but it still follows its reference and hides with it. The jsdom
 * suite mocks `@floating-ui/react`, so the cases run here.
 */
describe('a closed floating panel that is still mounted (real floating engine)', () => {
	/**
	 * A panel on a reference in a scroll container. A `fixed` container takes
	 * the reference out of the scroll of the page. The panel then has no CSS
	 * anchor, and keeps the `transform` position of floating-ui.
	 */
	function Harness({
		open,
		fixed = false,
		placement = 'bottom-start',
	}: {
		open: boolean
		fixed?: boolean
		placement?: Placement
	}) {
		const { refs, floatingStyles, placement: side } = useFloatingPanel({ placement, open })

		return (
			<>
				<div
					data-testid="scroller"
					style={{
						position: fixed ? 'fixed' : 'relative',
						top: 0,
						left: 0,
						width: 200,
						height: 200,
						overflow: 'auto',
					}}
				>
					<div style={{ height: 600, paddingTop: 100 }}>
						<button type="button" ref={refs.setReference}>
							Trigger
						</button>
					</div>
				</div>

				<div
					ref={refs.setFloating}
					data-testid="panel"
					data-placement={side}
					style={floatingStyles}
				>
					Panel
				</div>
			</>
		)
	}

	/** Opens the panel, waits for its first pass, and closes it. */
	async function openThenClose(fixed = false, placement?: Placement) {
		const { rerender } = renderUI(<Harness open fixed={fixed} placement={placement} />)

		const panel = screen.getByTestId('panel')

		await waitFor(() => expect(panel.style.left || panel.style.transform).not.toBe(''))

		await frames()

		rerender(<Harness open={false} fixed={fixed} placement={placement} />)

		return { panel, scroller: screen.getByTestId('scroller') }
	}

	it('hides when its reference scrolls out of view', async () => {
		const { panel, scroller } = await openThenClose()

		scroller.scrollTop = 300

		await waitFor(() => expect(panel).toHaveStyle({ visibility: 'hidden' }))
	})

	it('follows its reference when a scroll moves it', async () => {
		const { panel, scroller } = await openThenClose(true)

		const before = panel.getBoundingClientRect().top

		scroller.scrollTop = 10

		await waitFor(() => expect(panel.getBoundingClientRect().top).toBeNear(before - 10, PIXEL))
	})

	// A `top` panel on a reference near the top of the viewport flips to the
	// bottom side. A pass of the closed panel runs no flip, so the panel keeps
	// that side when a scroll gives the top side room again.
	it('keeps the side that the open panel took', async () => {
		const { rerender } = renderUI(<Harness open={false} fixed placement="top-start" />)

		const panel = screen.getByTestId('panel')

		const scroller = screen.getByTestId('scroller')

		scroller.scrollTop = 90

		rerender(<Harness open fixed placement="top-start" />)

		await waitFor(() => expect(panel).toHaveAttribute('data-placement', 'bottom-start'))

		await frames()

		rerender(<Harness open={false} fixed placement="top-start" />)

		const before = panel.getBoundingClientRect().top

		scroller.scrollTop = 0

		await waitFor(() => expect(panel.getBoundingClientRect().top).toBeNear(before + 90, PIXEL))

		expect(panel).toHaveAttribute('data-placement', 'bottom-start')
	})
})
