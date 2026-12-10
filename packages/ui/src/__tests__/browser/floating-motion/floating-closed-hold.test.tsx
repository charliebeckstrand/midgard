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
	 * the reference out of the scroll of the page, so the panel keeps the
	 * `transform` position of floating-ui and has no CSS anchor.
	 */
	function Harness({ open, fixed = false }: { open: boolean; fixed?: boolean }) {
		const { refs, floatingStyles } = useFloatingPanel({ placement: 'bottom-start', open })

		return (
			<>
				<div
					data-testid="scroller"
					style={{
						position: fixed ? 'fixed' : 'relative',
						top: 0,
						left: 0,
						width: 200,
						height: 100,
						overflow: 'auto',
					}}
				>
					<div style={{ height: 400, paddingTop: 20 }}>
						<button type="button" ref={refs.setReference}>
							Trigger
						</button>
					</div>
				</div>

				<div ref={refs.setFloating} data-testid="panel" style={floatingStyles}>
					Panel
				</div>
			</>
		)
	}

	/** Opens the panel, waits for its first pass, and closes it. */
	async function openThenClose(fixed = false) {
		const { rerender } = renderUI(<Harness open fixed={fixed} />)

		const panel = screen.getByTestId('panel')

		await waitFor(() => expect(panel.style.left || panel.style.transform).not.toBe(''))

		await frames()

		rerender(<Harness open={false} fixed={fixed} />)

		return { panel, scroller: screen.getByTestId('scroller') }
	}

	it('hides when its reference scrolls out of view', async () => {
		const { panel, scroller } = await openThenClose()

		scroller.scrollTop = 200

		await waitFor(() => expect(panel).toHaveStyle({ visibility: 'hidden' }))
	})

	it('follows its reference when a scroll moves it', async () => {
		const { panel, scroller } = await openThenClose(true)

		const before = panel.getBoundingClientRect().top

		scroller.scrollTop = 10

		await waitFor(() => expect(panel.getBoundingClientRect().top).toBeNear(before - 10, PIXEL))
	})
})
