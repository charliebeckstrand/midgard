import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Dialog, DialogBody, DialogPanel, DialogTitle } from '../../../components/dialog'
import { Input } from '../../../components/input'
import { UIProvider } from '../../../providers/ui'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * A surface whose container mounts after the surface opens (real engine, real
 * Motion). `FloatingPortal` puts its node in the page once, and a later `root` does not
 * move it. Only this project has both the real portal and the real exit, which
 * takes the node out of the page.
 */
const portals = () => document.querySelectorAll('[data-floating-ui-portal]')

const dialog = () => screen.getByRole('dialog')

/** `shown` is whether the page has the container. */
function App({ shown = true, defaultOpen = true }: { shown?: boolean; defaultOpen?: boolean }) {
	const [target, setTarget] = useState<HTMLElement | null>(null)

	const [open, setOpen] = useState(defaultOpen)

	return (
		<>
			<Button onClick={() => setOpen(true)}>Open</Button>
			<UIProvider portalContainer={target}>
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogPanel>
						<DialogTitle>Late</DialogTitle>
						<DialogBody>
							<Input aria-label="Name" autoFocus />
						</DialogBody>
					</DialogPanel>
				</Dialog>
			</UIProvider>
			{shown && <div ref={setTarget} data-testid="target" />}
		</>
	)
}

describe('a portal container that mounts after the surface opens (real engine, real Motion)', () => {
	it('gets a surface that opens in its commit, with the focus, and no node stays in the body', async () => {
		renderUI(<App />)

		await waitFor(() => expect(screen.getByTestId('target')).toContainElement(dialog()))

		expect(portals()).toHaveLength(1)

		await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus())
	})

	it('gets a surface that is open, and the close gives the focus back to the trigger', async () => {
		const { rerender } = renderUI(<App shown={false} defaultOpen={false} />)

		await userEvent.click(screen.getByRole('button', { name: 'Open' }))

		await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus())

		rerender(<App defaultOpen={false} />)

		await waitFor(() => expect(screen.getByTestId('target')).toContainElement(dialog()))

		expect(portals()).toHaveLength(1)

		await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus())

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(portals()).toHaveLength(0))

		await waitFor(() => expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus())
	})

	it('gets a surface that is open in another container, at each change', async () => {
		function Swap({ target }: { target: 'first' | 'second' | 'third' }) {
			const [node, setNode] = useState<HTMLElement | null>(null)

			return (
				<>
					<UIProvider portalContainer={node}>
						<Dialog open onOpenChange={() => {}}>
							<DialogPanel aria-label="Swap">Content</DialogPanel>
						</Dialog>
					</UIProvider>
					{(['first', 'second', 'third'] as const).map((name) => (
						<div key={name} ref={name === target ? setNode : undefined} data-testid={name} />
					))}
				</>
			)
		}

		const { rerender } = renderUI(<Swap target="first" />)

		await waitFor(() => expect(screen.getByTestId('first')).toContainElement(dialog()))

		rerender(<Swap target="second" />)

		await waitFor(() => expect(screen.getByTestId('second')).toContainElement(dialog()))

		rerender(<Swap target="third" />)

		await waitFor(() => expect(screen.getByTestId('third')).toContainElement(dialog()))

		expect(portals()).toHaveLength(1)
	})
})
