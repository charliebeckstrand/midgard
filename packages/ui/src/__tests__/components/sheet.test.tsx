import { describe, expect, it, vi } from 'vitest'
import { Sheet, SheetClose, SheetPanel } from '../../components/sheet'
import { panelAxis } from '../../hooks/use-panel-resize'
import { Direction } from '../../primitives/direction/direction'
import { k } from '../../recipes/kata/sheet'
import { shaku } from '../../recipes/kiso'
import { act, bySlot, fireEvent, getSlot, renderUI, screen, setupUser, waitFor } from '../helpers'
import { landPresenceExits } from '../mocks/motion-react'

describe('Sheet', () => {
	// The named `width` steps are max-widths on a panel that fills to them. `fit`
	// is the other kind of answer (the panel takes the width of what it holds,
	// capped at the screen less the inset it floats on) so it must drop the fill
	// rather than sit a cap on top of one. What the width comes to is a
	// measurement, which jsdom has none of; the browser suite asserts that.
	it('sizes a fitted sheet to its content rather than filling to a step', () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel width="fit" aria-label="Index">
					content
				</SheetPanel>
			</Sheet>,
		)

		const panel = getSlot(document.body, 'sheet')

		expect(panel).toHaveClass('sm:w-max')

		// The screen less the inset the panel floats on, which is the cap the reader
		// asked for and the widest a fitted panel is drawn at.
		expect(panel).toHaveClass('sm:max-w-[calc(100%-2rem)]')

		expect(panel).not.toHaveClass('sm:max-w-md')
	})

	// The CSS resolves a logical side, so the markup is the same in each
	// direction, and the server render needs no read of the direction.
	it.each(['ltr', 'rtl'] as const)('docks and slides a start sheet in CSS (%s)', (dir) => {
		renderUI(
			<Direction dir={dir}>
				<Sheet open onOpenChange={() => {}}>
					<SheetPanel side="start" aria-label="Start">
						content
					</SheetPanel>
				</Sheet>
			</Direction>,
		)

		const panel = getSlot(document.body, 'sheet')

		expect(panel).toHaveClass('start-0', 'sm:start-4')

		expect(panel).not.toHaveClass('left-0', 'right-0')

		expect(panel).toHaveAttribute(
			'data-initial-transform',
			'translateX(calc(-100% * var(--ui-inline-sign)))',
		)
	})

	it('renders children with role="dialog" when open', () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel>Sheet content</SheetPanel>
			</Sheet>,
		)

		const el = screen.getByRole('dialog')

		expect(el).toBeInTheDocument()

		expect(el).toHaveAttribute('aria-modal', 'true')

		expect(screen.getByText('Sheet content')).toBeInTheDocument()
	})

	it('omits aria-modal on a non-modal sheet', () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel modal={false}>Peek content</SheetPanel>
			</Sheet>,
		)

		// A hover-peek neither traps focus nor locks scroll; announcing it as
		// modal would tell AT the rest of the page is inert when it isn't.
		expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-modal')
	})

	it('does not render when closed', () => {
		renderUI(
			<Sheet open={false} onOpenChange={() => {}}>
				<SheetPanel>Hidden</SheetPanel>
			</Sheet>,
		)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('paints a backdrop on a non-modal sheet when backdrop is set', () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel modal={false} backdrop aria-label="Peek">
					Peek content
				</SheetPanel>
			</Sheet>,
		)

		expect(document.querySelector('[data-slot="overlay-backdrop"]')).not.toBeNull()

		// Backdrop without modality: still not announced modal, page not locked.
		expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-modal')

		expect(document.body.style.overflow).toBe('')
	})

	it('dims no page for a non-modal sheet by default', () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel modal={false} aria-label="Peek">
					Peek content
				</SheetPanel>
			</Sheet>,
		)

		expect(document.querySelector('[data-page-dim]')).toBeNull()
	})

	it('names a title-less sheet via the aria-label escape hatch', () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel aria-label="Navigation">content</SheetPanel>
			</Sheet>,
		)

		expect(screen.getByRole('dialog')).toHaveAccessibleName('Navigation')
	})
})

describe('SheetClose', () => {
	it('invokes the child onClick and closes the sheet when clicked', () => {
		const childOnClick = vi.fn()

		const onOpenChange = vi.fn()

		renderUI(
			<Sheet open onOpenChange={onOpenChange}>
				<SheetPanel footer={false}>
					<SheetClose>
						<button type="button" onClick={childOnClick}>
							Close
						</button>
					</SheetClose>
				</SheetPanel>
			</Sheet>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(childOnClick).toHaveBeenCalledOnce()

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	// A `top` or `bottom` sheet spans the screen, less its insets when it floats.
	// A width step is a cap across a side-docked panel, so no step can apply
	// here, the default `md` included.
	it.each(['top', 'bottom'] as const)('gives a %s sheet no width cap at any step', (side) => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel side={side} aria-label="Banner">
					content
				</SheetPanel>
			</Sheet>,
		)

		expect(getSlot(document.body, 'sheet').className).not.toMatch(/sm:max-w-/)

		for (const width of Object.keys(shaku.panel) as (keyof typeof shaku.panel)[]) {
			expect(k({ side, width }).base).not.toMatch(/sm:max-w-/)
		}
	})

	it.each(['right', 'left'] as const)('caps a %s sheet at the step it asks for', (side) => {
		expect(k({ side }).base).toContain(shaku.panel.md)

		expect(k({ side, width: 'xs' }).base).toContain(shaku.panel.xs)

		expect(k({ side, width: 'xs' }).base).not.toContain(shaku.panel.md)
	})
})

describe('Sheet uncontrolled', () => {
	it('opens from defaultOpen', () => {
		renderUI(
			<Sheet defaultOpen>
				<SheetPanel>Sheet body</SheetPanel>
			</Sheet>,
		)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		expect(screen.getByText('Sheet body')).toBeInTheDocument()
	})

	it('stays closed with neither open nor defaultOpen', () => {
		renderUI(
			<Sheet>
				<SheetPanel>Hidden</SheetPanel>
			</Sheet>,
		)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('closes itself when uncontrolled and a SheetClose is activated', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Sheet defaultOpen onOpenChange={onOpenChange}>
				<SheetPanel>
					<SheetClose>
						<button type="button">Done</button>
					</SheetClose>
				</SheetPanel>
			</Sheet>,
		)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		fireEvent.click(screen.getByText('Done'))

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})
})

/*
 * `onOpenComplete` says the panel is up, not that an animation ran. The motion mock
 * lands the enter slide at the mount, as the library does. A `side` swap changes the
 * preset, so it lands again, and the latch must hold the report to one per open.
 */
describe('Sheet onOpenComplete', () => {
	const sheet = ({
		open,
		...props
	}: {
		open: boolean
		side?: 'right' | 'top'
		onOpenComplete: () => void
	}) => (
		<Sheet open={open} onOpenChange={() => {}}>
			<SheetPanel {...props} aria-label="Resolve">
				content
			</SheetPanel>
		</Sheet>
	)

	it('reports the landing once, not once per render', async () => {
		const onOpenComplete = vi.fn()

		const { rerender } = renderUI(sheet({ open: true, side: 'right', onOpenComplete }))

		await waitFor(() => expect(onOpenComplete).toHaveBeenCalledOnce())

		rerender(sheet({ open: true, side: 'top', onOpenComplete }))

		rerender(sheet({ open: true, side: 'right', onOpenComplete }))

		// Still one arrival. The latch resets when the sheet closes, not on every landing.
		expect(onOpenComplete).toHaveBeenCalledOnce()
	})

	it('says nothing while the sheet is closed', () => {
		const onOpenComplete = vi.fn()

		const { rerender } = renderUI(sheet({ open: false, side: 'right', onOpenComplete }))

		rerender(sheet({ open: false, side: 'top', onOpenComplete }))

		expect(onOpenComplete).not.toHaveBeenCalled()
	})
})

describe('Sheet onCloseComplete', () => {
	const sheet = (open: boolean, onCloseComplete: () => void) => (
		<Sheet open={open} onOpenChange={() => {}}>
			<SheetPanel onCloseComplete={onCloseComplete} aria-label="Panel">
				content
			</SheetPanel>
		</Sheet>
	)

	it('reports once the exit completes, not at the close', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(sheet(true, onCloseComplete))

		rerender(sheet(false, onCloseComplete))

		// The mock presence holds the exit until the test lands it.
		expect(onCloseComplete).not.toHaveBeenCalled()

		act(() => landPresenceExits())

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})

	it('says nothing for an open, or for a panel that mounts closed', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(sheet(false, onCloseComplete))

		rerender(sheet(true, onCloseComplete))

		expect(onCloseComplete).not.toHaveBeenCalled()
	})
})

describe('Sheet handle', () => {
	/** A sheet with a grab bar, and the bar itself. */
	function renderHandled(side: 'top' | 'right' | 'bottom' | 'left') {
		const rendered = renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel handle side={side} aria-label="Panel">
					<p>Body</p>
				</SheetPanel>
			</Sheet>,
		)

		return {
			handle: getSlot(rendered.container, 'sheet-handle'),
			panel: getSlot(rendered.container, 'sheet'),
		}
	}

	/** The size the panel settles at after `key` is pressed twice. */
	/** The size that the panel states after a press of `key`, or `''` when the key sets none. */
	async function pressed(side: 'top' | 'right' | 'bottom' | 'left', key: string) {
		const { handle, panel } = renderHandled(side)

		handle.focus()

		await setupUser().keyboard(key)

		return panel.style[panelAxis(side)]
	}

	it('states a dragged size on the axis the panel is docked across', async () => {
		const { handle, panel } = renderHandled('top')

		handle.focus()

		await setupUser().keyboard('{ArrowDown}{ArrowDown}')

		// A sheet along the top is resized by its height, so a width here would
		// state a number the gesture never took, and clamp the panel with it.
		expect(panel.style.height).not.toBe('')

		expect(panel.style.width).toBe('')
	})

	// A grip on a sheet docked across is a row of the panel at its edge. A
	// full-height area there would put a `touch-none` separator over every control
	// in the panel, and a strip laid over the panel covered the slot next to it.
	it.each(['top', 'bottom'] as const)('puts the %s grip in the flow at its edge', (side) => {
		const { handle } = renderHandled(side)

		expect(handle).not.toHaveClass('absolute')

		expect(handle).not.toHaveClass('inset-y-0')
	})

	it.each(['right', 'left'] as const)('gives the %s grip the full height', (side) => {
		expect(renderHandled(side).handle).toHaveClass('inset-y-0')
	})

	// Escape during a drag cancels the drag, and the sheet stays open.
	it('cancels a drag on Escape, and keeps the sheet open', () => {
		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<Sheet open onOpenChange={onOpenChange}>
				<SheetPanel handle side="right" aria-label="Panel">
					<p>Body</p>
				</SheetPanel>
			</Sheet>,
		)

		const grip = getSlot(container, 'sheet-handle')

		fireEvent.pointerDown(grip, { pointerId: 1, button: 0, isPrimary: true, pointerType: 'mouse' })

		fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

		expect(onOpenChange).not.toHaveBeenCalled()

		fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('renders no handle unless asked, and a window splitter when asked', () => {
		const { container } = renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel aria-label="Panel">
					<p>Body</p>
				</SheetPanel>
			</Sheet>,
		)

		expect(bySlot(container, 'sheet-handle')).toBeNull()

		const { handle } = renderHandled('right')

		expect(screen.getByRole('separator', { name: 'Resize panel' })).toBe(handle)

		// The separator's own line, not the axis it moves on: a grip on the inner
		// edge of a right-hand sheet stands vertically and resizes horizontally.
		expect(handle).toHaveAttribute('aria-orientation', 'vertical')

		expect(handle).toHaveAttribute('aria-valuenow')

		expect(handle.tabIndex).toBe(0)

		// The APG window splitter names its primary pane: the sheet panel.
		const panel = handle.closest<HTMLElement>('[data-slot="sheet"]')

		expect(panel?.id).toBeTruthy()

		expect(handle).toControl(panel)
	})

	it('grows a panel away from the edge it is docked to, whichever edge that is', async () => {
		// The gesture is keyed on the docked side and not the axis, because the
		// axis alone cannot say which way is bigger. A sheet on the left grows as
		// its inner edge travels right, and one on the right as it travels left;
		// keyed on the axis, one of each pair runs backwards.
		//
		// An unmeasured panel covers none of the screen, so the key that shrinks it
		// has nowhere to go and sets no size.
		for (const [side, grow, shrink] of [
			['right', '{ArrowLeft}', '{ArrowRight}'],
			['left', '{ArrowRight}', '{ArrowLeft}'],
			['bottom', '{ArrowUp}', '{ArrowDown}'],
			['top', '{ArrowDown}', '{ArrowUp}'],
		] as const) {
			expect(Number.parseFloat(await pressed(side, grow)), side).toBeGreaterThan(0)

			expect(await pressed(side, shrink), side).toBe('')
		}
	})
})
