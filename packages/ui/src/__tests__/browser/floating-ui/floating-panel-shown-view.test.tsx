import type { Middleware } from '@floating-ui/react'
import { describe, expect, it } from 'vitest'
import { useFloatingPosition } from '../../../primitives/floating/use-floating-position'
import { frames, renderUI, screen, waitFor } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The tracker of an anchored panel places nothing when a pass shows what the
 * panel shows. It must compare the pass with the view that the panel renders,
 * not with the view of its own last pass. A pass that the tracker does not
 * start, such as a call of `update`, also renders a view. A pass of the
 * tracker can also give another view than the pass of `update` that it starts,
 * because each pass writes the size of the panel. In CI, a grown grid editor
 * then stayed 16px past the bottom edge of its cell.
 *
 * The case moves the panel with a call of `update`, then starts a pass of the
 * tracker that gives the first view again. The jsdom suite mocks
 * `@floating-ui/react`, so the case runs here.
 */
describe('a floating panel that a pass outside the tracker moved (real floating engine)', () => {
	/** The distance that the middleware adds below the reference, in px. */
	let drop = 0

	const chain: Middleware[] = [{ name: 'drop', fn: ({ y }) => ({ y: y + drop }) }]

	let update = () => {}

	function Harness() {
		const panel = useFloatingPosition({ placement: 'bottom-start', open: true, middleware: chain })

		update = panel.update

		return (
			<>
				<button type="button" ref={panel.refs.setReference}>
					Trigger
				</button>

				<div ref={panel.refs.setFloating} data-testid="panel" style={panel.floatingStyles}>
					Panel
				</div>
			</>
		)
	}

	it('goes back to the view of the last pass', async () => {
		renderUI(<Harness />)

		const trigger = screen.getByRole('button', { name: 'Trigger' })

		const panel = screen.getByTestId('panel')

		const gap = () => panel.getBoundingClientRect().top - trigger.getBoundingClientRect().bottom

		await waitFor(() => expect(gap()).toBeNear(0, PIXEL))

		await frames(2)

		drop = 10

		update()

		await waitFor(() => expect(gap()).toBeNear(10, PIXEL))

		drop = 0

		// `autoUpdate` places the panel on a resize of the window.
		window.dispatchEvent(new Event('resize'))

		await waitFor(() => expect(gap()).toBeNear(0, PIXEL))
	})
})
