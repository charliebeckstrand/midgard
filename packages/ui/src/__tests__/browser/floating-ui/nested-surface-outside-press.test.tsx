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
					<SheetPanel side="start" modal={false} footer={false} aria-label="Navigation">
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

/** Presses and clicks `element` near its top-left corner, as a reader does. */
function pressAndClick(element: Element) {
	const rect = element.getBoundingClientRect()

	const point = { clientX: rect.left + 4, clientY: rect.top + 4, bubbles: true }

	fireEvent.pointerDown(element, point)

	fireEvent.pointerUp(element, point)

	fireEvent.click(element, { ...point, detail: 1 })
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

	it('closes only a dialog on its backdrop, and not a non-modal sheet under it', async () => {
		renderUI(<DialogOverSheet />)

		fireEvent.click(screen.getByRole('button', { name: 'Open sheet' }))

		await screen.findByTestId('sheet-body')

		fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }))

		const dialog = (await screen.findByTestId('dialog-body')).closest('[data-slot="overlay"]')

		// The sheet has a backdrop with no paint too, so query the backdrop of the dialog.
		pressAndClick(getSlot(dialog ?? document.body, 'overlay-backdrop'))

		await waitFor(() => expect(screen.queryByTestId('dialog-body')).toBeNull())

		expect(screen.getByTestId('sheet-body')).toBeInTheDocument()
	})

	it('closes a dialog on its backdrop past a sheet in it that an outside press does not close', async () => {
		renderUI(<SheetInDialog />)

		fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }))

		fireEvent.click(await screen.findByRole('button', { name: 'Open sheet' }))

		await screen.findByTestId('sheet-body')

		pressAndClick(getSlot(document.body, 'overlay-backdrop'))

		await waitFor(() => expect(screen.queryByTestId('dialog-body')).toBeNull())
	})
})

/** A modal Dialog and a non-modal Sheet that both open from the page. */
function DialogOverSheet() {
	const [sheetOpen, setSheetOpen] = useState(false)

	const [dialogOpen, setDialogOpen] = useState(false)

	return (
		<>
			<button type="button" onClick={() => setSheetOpen(true)}>
				Open sheet
			</button>
			<button type="button" onClick={() => setDialogOpen(true)}>
				Open dialog
			</button>
			<Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
				<SheetPanel side="start" modal={false} footer={false} aria-label="Navigation">
					<p data-testid="sheet-body">Sheet</p>
				</SheetPanel>
			</Sheet>
			<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
				<DialogPanel aria-label="Report">
					<p data-testid="dialog-body">Dialog</p>
				</DialogPanel>
			</Dialog>
		</>
	)
}

/** A non-modal Sheet that an outside press does not close, which opens from inside a modal Dialog. */
function SheetInDialog() {
	const [dialogOpen, setDialogOpen] = useState(false)

	const [sheetOpen, setSheetOpen] = useState(false)

	return (
		<>
			<button type="button" onClick={() => setDialogOpen(true)}>
				Open dialog
			</button>
			<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
				<DialogPanel aria-label="Report">
					<p data-testid="dialog-body">Dialog</p>
					<button type="button" onClick={() => setSheetOpen(true)}>
						Open sheet
					</button>
					<Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
						<SheetPanel
							side="start"
							modal={false}
							dismissOnBackdrop={false}
							footer={false}
							aria-label="Navigation"
						>
							<p data-testid="sheet-body">Sheet</p>
						</SheetPanel>
					</Sheet>
				</DialogPanel>
			</Dialog>
		</>
	)
}
