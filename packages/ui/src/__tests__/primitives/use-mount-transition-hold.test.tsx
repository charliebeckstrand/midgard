import { useRef, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { MountHold } from '../../primitives/mount'
import { useMountTransitionHold } from '../../primitives/mount/use-mount-transition-hold'
import { renderUI, screen, setupUser } from '../helpers'
import { stubRunningTransitions } from '../helpers/running-transitions'

/** A panel whose close is a CSS transition of `height`, with a toggle. */
function Panel({ defaultOpen }: { defaultOpen: boolean }) {
	const [open, setOpen] = useState(defaultOpen)

	const ref = useRef<HTMLDivElement>(null)

	const hold = useMountTransitionHold(ref, open, 'always', 'height')

	return (
		<>
			<button type="button" onClick={() => setOpen(!open)}>
				Toggle
			</button>
			<div ref={ref}>
				<MountHold hold={hold} name="panel">
					<p>Content</p>
				</MountHold>
			</div>
		</>
	)
}

/**
 * The hold of a panel whose close is a CSS transition. It reads the transitions
 * after the close commits, and rests the panel when they land, or at once when
 * none runs.
 */
describe('useMountTransitionHold', () => {
	it('starts at rest for a panel that mounts closed', () => {
		renderUI(<Panel defaultOpen={false} />)

		expect(screen.getByText('Content')).not.toBeVisible()
	})

	it('keeps the panel live until the close lands', async () => {
		const user = setupUser()

		renderUI(<Panel defaultOpen />)

		const close = stubRunningTransitions('height')

		await user.click(screen.getByRole('button', { name: 'Toggle' }))

		expect(screen.getByText('Content')).toBeVisible()

		await close.land()

		expect(screen.getByText('Content')).not.toBeVisible()
	})

	it('rests the panel in the commit of a close that runs no transition', async () => {
		const user = setupUser()

		renderUI(<Panel defaultOpen />)

		await user.click(screen.getByRole('button', { name: 'Toggle' }))

		expect(screen.getByText('Content')).not.toBeVisible()
	})

	it('does not rest a panel that opens before the close lands', async () => {
		const user = setupUser()

		renderUI(<Panel defaultOpen />)

		const close = stubRunningTransitions('height')

		await user.click(screen.getByRole('button', { name: 'Toggle' }))

		await user.click(screen.getByRole('button', { name: 'Toggle' }))

		await close.land()

		expect(screen.getByText('Content')).toBeVisible()
	})
})
