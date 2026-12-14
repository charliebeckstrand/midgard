import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { Sheet, SheetPanel } from '../../../components/sheet'
import { fireEvent, renderUI, screen, waitFor } from '../../helpers'

/**
 * Outside-press across two *unrelated* surfaces (real floating engine).
 *
 * `isOutsidePress` spares a press in another portal only when the surface in
 * it opened from inside the boundary: a submenu, or a picker that opens from
 * inside a popover. A sibling surface, which opened from the page, gets no
 * such pass.
 *
 * Portals here are flat, not nested. `Portal` passes an explicit `root` under
 * a `<UIProvider>`, so the portal of each surface is a sibling `<div>` under one
 * node, and the DOM ancestry carries no nesting information. The reference that
 * each `Portal` publishes is the one discriminator.
 *
 * Two surfaces must be open at once. A pointer-driven open dismisses the first
 * surface, so the second opens through the controlled `open` prop, or through a
 * click with no pointer press.
 *
 * The jsdom suite mocks `@floating-ui/react` away, so only this project can
 * assert it.
 */
/** Presses `element` near its top-left corner. */
function press(element: HTMLElement) {
	const rect = element.getBoundingClientRect()

	fireEvent.pointerDown(element, { clientX: rect.left + 4, clientY: rect.top + 4, bubbles: true })
}

/**
 * A Popover and a non-modal Sheet that both open from the page. Neither opens
 * from inside the other. The Sheet opens after the mount, because an overlay
 * that is open at the mount renders in place until the hydration.
 */
function PopoverBesideSheet() {
	const [sheetOpen, setSheetOpen] = useState(false)

	return (
		<>
			<button type="button" onClick={() => setSheetOpen(true)}>
				Open sheet
			</button>
			<Popover>
				<PopoverTrigger>
					<button type="button">Open popover</button>
				</PopoverTrigger>
				<PopoverContent aria-label="Beside">
					<p data-testid="popover-body">Popover</p>
				</PopoverContent>
			</Popover>
			<Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
				<SheetPanel side="start" modal={false} footer={false} aria-label="Navigation">
					<p data-testid="sheet-body">Sheet</p>
				</SheetPanel>
			</Sheet>
		</>
	)
}

describe('outside press across sibling surfaces (real browser)', () => {
	it('dismisses a panel when the press lands in an unrelated sibling surface', async () => {
		renderUI(
			<div>
				<Popover>
					<PopoverTrigger>
						<button type="button">Open first</button>
					</PopoverTrigger>
					<PopoverContent aria-label="First">
						<p data-testid="first-body">First panel</p>
					</PopoverContent>
				</Popover>

				{/* Independent surface, held open so no pointer press opens it. */}
				<Popover open>
					<PopoverTrigger>
						<button type="button">Second trigger</button>
					</PopoverTrigger>
					<PopoverContent aria-label="Second">
						<p data-testid="second-body">Second panel</p>
					</PopoverContent>
				</Popover>
			</div>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Open first' }))

		await screen.findByTestId('first-body')

		const second = screen.getByTestId('second-body')

		const rect = second.getBoundingClientRect()

		// A press inside the second panel is outside the first, and the second is
		// no descendant of it: nothing about the first surface encloses it.
		fireEvent.pointerDown(second, {
			clientX: rect.left + 4,
			clientY: rect.top + 4,
			bubbles: true,
		})

		await waitFor(() => expect(screen.queryByTestId('first-body')).toBeNull())
	})

	it('dismisses a panel when the press lands in a non-modal Sheet that opened from the page', async () => {
		renderUI(<PopoverBesideSheet />)

		fireEvent.click(screen.getByRole('button', { name: 'Open sheet' }))

		const sheet = await screen.findByTestId('sheet-body')

		// A click with no pointer press, so the non-modal Sheet stays open.
		fireEvent.click(screen.getByRole('button', { name: 'Open popover' }))

		await screen.findByTestId('popover-body')

		press(sheet)

		await waitFor(() => expect(screen.queryByTestId('popover-body')).toBeNull())

		// The press is in the Sheet, so the Sheet stays.
		expect(screen.getByTestId('sheet-body')).toBeInTheDocument()
	})

	it('dismisses a non-modal Sheet when the press lands in a panel that opened from the page', async () => {
		renderUI(<PopoverBesideSheet />)

		fireEvent.click(screen.getByRole('button', { name: 'Open sheet' }))

		await screen.findByTestId('sheet-body')

		fireEvent.click(screen.getByRole('button', { name: 'Open popover' }))

		press(await screen.findByTestId('popover-body'))

		await waitFor(() => expect(screen.queryByTestId('sheet-body')).toBeNull())

		expect(screen.getByTestId('popover-body')).toBeInTheDocument()
	})

	it('still spares a press in a surface opened from inside the panel', async () => {
		renderUI(
			<Popover>
				<PopoverTrigger>
					<button type="button">Open outer</button>
				</PopoverTrigger>
				<PopoverContent aria-label="Outer">
					<p data-testid="outer-body">Outer panel</p>

					<Popover>
						<PopoverTrigger>
							<button type="button">Open inner</button>
						</PopoverTrigger>
						<PopoverContent aria-label="Inner">
							<p data-testid="inner-body">Inner panel</p>
						</PopoverContent>
					</Popover>
				</PopoverContent>
			</Popover>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Open outer' }))

		await screen.findByTestId('outer-body')

		fireEvent.click(screen.getByRole('button', { name: 'Open inner' }))

		await screen.findByTestId('inner-body')

		const inner = screen.getByTestId('inner-body')

		const rect = inner.getBoundingClientRect()

		fireEvent.pointerDown(inner, {
			clientX: rect.left + 4,
			clientY: rect.top + 4,
			bubbles: true,
		})

		// The inner surface opened from inside the outer panel, so the outer one
		// must survive a press within it. This is the case the predicate exists for
		// and any fix has to keep it.
		await waitFor(() => expect(screen.getByTestId('inner-body')).toBeInTheDocument())

		expect(screen.getByTestId('outer-body')).toBeInTheDocument()
	})
})
