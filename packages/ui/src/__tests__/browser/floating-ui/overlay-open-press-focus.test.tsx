import type { ReactNode } from 'react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Overlay } from '../../../primitives/overlay/overlay'
import { frames, renderUI, screen, waitFor } from '../../helpers'

/**
 * A press that opens an overlay on its `pointerdown` sends its `mousedown`
 * after the open. The browser finds the target of a mouse press one time, so
 * that `mousedown` goes to the trigger, under the backdrop. Its default action
 * moves the focus to the trigger, or to `<body>` for a trigger that cannot get
 * the focus. The overlay stops that default action, so the focus stays where
 * the open put it.
 *
 * The cases press with a real mouse. Each trigger opens on `pointerdown`.
 */

type Trigger = 'button' | 'focusable div' | 'plain div'

const triggers: Trigger[] = ['button', 'focusable div', 'plain div']

/** A trigger that opens on `pointerdown`. */
function PressTrigger({ kind, onOpen }: { kind: Trigger; onOpen: () => void }) {
	if (kind === 'button') {
		return (
			<button type="button" data-testid="trigger" onPointerDown={onOpen}>
				Open
			</button>
		)
	}

	return (
		<div
			data-testid="trigger"
			tabIndex={kind === 'focusable div' ? 0 : undefined}
			onPointerDown={onOpen}
		>
			Open
		</div>
	)
}

function ModalHarness({ kind }: { kind: Trigger }) {
	const [open, setOpen] = useState(false)

	return (
		<>
			<PressTrigger kind={kind} onOpen={() => setOpen(true)} />
			<Drawer open={open} onOpenChange={setOpen}>
				<DrawerPanel aria-label="Edit">
					<DrawerTitle>Edit</DrawerTitle>
					<DrawerBody>
						<input aria-label="Name" />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>
		</>
	)
}

function NonModalHarness({ kind, children }: { kind: Trigger; children: ReactNode }) {
	const [open, setOpen] = useState(false)

	return (
		<>
			<PressTrigger kind={kind} onOpen={() => setOpen(true)} />
			{children}
			{/* An outside press closes a non-modal overlay. The click of the press that
			opens this one lands outside it, so the case turns that off. */}
			<Overlay open={open} onOpenChange={setOpen} modal={false} dismissOnBackdrop={false}>
				<div className="pointer-events-auto">Panel</div>
			</Overlay>
		</>
	)
}

describe('the press that opens an overlay on pointerdown', () => {
	for (const kind of triggers) {
		it(`leaves the focus on the dialog, from a ${kind} with no focus`, async () => {
			renderUI(<ModalHarness kind={kind} />)

			await userEvent.click(screen.getByTestId('trigger'))

			const dialog = await screen.findByRole('dialog', { name: 'Edit' })

			await frames(4)

			expect(dialog).toHaveFocus()
		})
	}

	it('leaves the focus on the dialog, from a trigger that has the focus', async () => {
		renderUI(<ModalHarness kind="button" />)

		const trigger = screen.getByTestId('trigger')

		trigger.focus()

		await userEvent.click(trigger)

		const dialog = await screen.findByRole('dialog', { name: 'Edit' })

		await frames(4)

		expect(dialog).toHaveFocus()
	})

	it('does not move the focus for a non-modal overlay', async () => {
		renderUI(
			<NonModalHarness kind="button">
				<input aria-label="Note" />
			</NonModalHarness>,
		)

		const note = screen.getByRole('textbox', { name: 'Note' })

		note.focus()

		await userEvent.click(screen.getByTestId('trigger'))

		await waitFor(() => expect(screen.getByText('Panel')).toBeInTheDocument())

		await frames(4)

		expect(note).toHaveFocus()
	})

	it('lets the next press move the focus', async () => {
		renderUI(<ModalHarness kind="button" />)

		await userEvent.click(screen.getByTestId('trigger'))

		const field = await screen.findByRole('textbox', { name: 'Name' })

		await userEvent.click(field)

		expect(field).toHaveFocus()
	})
})
