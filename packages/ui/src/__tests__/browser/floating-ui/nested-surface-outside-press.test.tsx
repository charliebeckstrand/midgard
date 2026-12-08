import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { Sheet, SheetPanel } from '../../../components/sheet'
import { fireEvent, getSlot, renderUI, screen, waitFor } from '../../helpers'

/**
 * An outside press over a surface in another surface (real floating engine).
 *
 * A press outside both surfaces closes only the top surface, as Escape does.
 * The next press closes the surface below. The jsdom suite mocks
 * `@floating-ui/react` away, so only this project can assert it.
 */

/** A popover inside an overlay that opens from a button, so the overlay mounts after hydration. */
function PopoverInOverlay({ modal }: { modal: boolean }) {
	const [open, setOpen] = useState(false)

	const popover = (
		<Popover>
			<PopoverTrigger>
				<button type="button">Open popover</button>
			</PopoverTrigger>
			<PopoverContent aria-label="Options">
				<p data-testid="popover-body">Popover</p>
			</PopoverContent>
		</Popover>
	)

	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				Open overlay
			</button>
			<p data-testid="page">Page</p>
			{modal ? (
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogPanel aria-label="Report">
						<p data-testid="overlay-body">Dialog</p>
						{popover}
					</DialogPanel>
				</Dialog>
			) : (
				<Sheet open={open} onOpenChange={setOpen}>
					<SheetPanel side="start" modal={false} footer={null} aria-label="Navigation">
						<p data-testid="overlay-body">Sheet</p>
						{popover}
					</SheetPanel>
				</Sheet>
			)}
		</>
	)
}

/** Opens the overlay, and then the popover in it. */
async function openBoth(modal: boolean) {
	renderUI(<PopoverInOverlay modal={modal} />)

	fireEvent.click(screen.getByRole('button', { name: 'Open overlay' }))

	await screen.findByTestId('overlay-body')

	fireEvent.click(screen.getByRole('button', { name: 'Open popover' }))

	await screen.findByTestId('popover-body')
}

/** A press and a click by a pointer on `element`, as a reader makes them. */
function pressAndClick(element: Element) {
	fireEvent.pointerDown(element, { bubbles: true })

	fireEvent.pointerUp(element, { bubbles: true })

	fireEvent.click(element, { detail: 1 })
}

describe('outside press over nested surfaces (real browser)', () => {
	it('closes only the popover on a press on the backdrop of a modal dialog', async () => {
		await openBoth(true)

		pressAndClick(getSlot(document.body, 'overlay-backdrop'))

		await waitFor(() => expect(screen.queryByTestId('popover-body')).toBeNull())

		expect(screen.getByTestId('overlay-body')).toBeInTheDocument()

		pressAndClick(getSlot(document.body, 'overlay-backdrop'))

		await waitFor(() => expect(screen.queryByTestId('overlay-body')).toBeNull())
	})

	it('closes only the popover on a press on the page beside a non-modal sheet', async () => {
		await openBoth(false)

		pressAndClick(screen.getByTestId('page'))

		await waitFor(() => expect(screen.queryByTestId('popover-body')).toBeNull())

		expect(screen.getByTestId('overlay-body')).toBeInTheDocument()

		pressAndClick(screen.getByTestId('page'))

		await waitFor(() => expect(screen.queryByTestId('overlay-body')).toBeNull())
	})
})
