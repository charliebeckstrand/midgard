import { renderHook } from '@testing-library/react'
import { createRef, useLayoutEffect, useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Card } from '../../components/card'
import { Sheet, SheetPanel } from '../../components/sheet'
import { Overlay } from '../../primitives/overlay/overlay'
import { useOverlayLayer } from '../../primitives/overlay/use-overlay-layer'
import { k } from '../../recipes/kata/overlay'
import { isUnderEnteringOverlay } from '../../utilities/layer-stack'
import { act, attach, fireEvent, getSlot, renderUI, screen, waitFor } from '../helpers'

/** The backdrop of the open overlay. */
const backdrop = () => getSlot(document, 'overlay-backdrop')

/** The root of the open overlay. */
const overlayRoot = () => getSlot(document, 'overlay')

describe('Overlay', () => {
	it('renders children when open', () => {
		renderUI(
			<Overlay open onOpenChange={() => {}}>
				<span>Overlay content</span>
			</Overlay>,
		)

		expect(screen.getByText('Overlay content')).toBeInTheDocument()
	})

	it('does not render when closed', () => {
		renderUI(
			<Overlay open={false} onOpenChange={() => {}}>
				<span>Hidden</span>
			</Overlay>,
		)

		expect(screen.queryByText('Hidden')).not.toBeInTheDocument()
	})

	it('calls onOpenChange(false) on Escape key', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Overlay open onOpenChange={onOpenChange}>
				<span>content</span>
			</Overlay>,
		)

		fireEvent.keyDown(document, { key: 'Escape' })

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('hides body overflow when open', () => {
		renderUI(
			<Overlay open onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(document.body.style.overflow).toBe('hidden')
	})

	it('restores body overflow on unmount', () => {
		const { unmount } = renderUI(
			<Overlay open onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		unmount()

		expect(document.body.style.overflow).toBe('')
	})

	it('closes for a press that starts on the backdrop', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Overlay open onOpenChange={onOpenChange}>
				<span>content</span>
			</Overlay>,
		)

		fireEvent.pointerDown(backdrop())

		fireEvent.click(backdrop(), { detail: 1 })

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	// On iOS, a tap that opens an overlay on its lift sends its click after the
	// overlay is up. That click lands on the backdrop with no press there.
	it('stays open for a click whose press started before the overlay opened', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Overlay open onOpenChange={onOpenChange}>
				<span>content</span>
			</Overlay>,
		)

		fireEvent.click(backdrop(), { detail: 1 })

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('stays open for a stray click after a press that ended off the backdrop', () => {
		const onOpenChange = vi.fn()

		const overlay = (open: boolean) => (
			<Overlay open={open} onOpenChange={onOpenChange}>
				<span>content</span>
			</Overlay>
		)

		const { rerender } = renderUI(overlay(true))

		// A press that starts on the backdrop and ends in the panel clicks no backdrop.
		fireEvent.pointerDown(backdrop())

		fireEvent.pointerUp(screen.getByText('content'))

		fireEvent.click(backdrop(), { detail: 1 })

		// A press that the browser cancels clicks nothing.
		fireEvent.pointerDown(backdrop())

		fireEvent.pointerCancel(backdrop())

		fireEvent.click(backdrop(), { detail: 1 })

		// A press of an earlier open does not count after a reopen.
		fireEvent.pointerDown(backdrop())

		rerender(overlay(false))

		rerender(overlay(true))

		fireEvent.click(backdrop(), { detail: 1 })

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	// React carries a click in the portal up the component tree. A press on the
	// backdrop dismisses the overlay and does nothing more, so an ancestor must not see it.
	it('keeps a backdrop click from the click handler of a consumer ancestor', () => {
		const onOpenChange = vi.fn()

		const onAncestorClick = vi.fn()

		renderUI(
			<Card onClick={onAncestorClick}>
				<Overlay open onOpenChange={onOpenChange}>
					<span>content</span>
				</Overlay>
			</Card>,
		)

		fireEvent.click(backdrop())

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)

		expect(onAncestorClick).not.toHaveBeenCalled()
	})

	it('does not close on backdrop click when dismissOnBackdrop=false', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Overlay open dismissOnBackdrop={false} onOpenChange={onOpenChange}>
				<span>content</span>
			</Overlay>,
		)

		fireEvent.click(backdrop())

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	// With `backdrop={false}`, a modal overlay keeps a backdrop with no paint, and a
	// press outside the panel lands on it.
	it('closes on a press outside the panel when modal and backdrop={false}', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Overlay open backdrop={false} onOpenChange={onOpenChange}>
				<span>content</span>
			</Overlay>,
		)

		expect(backdrop().className).toBe('absolute inset-0')

		fireEvent.click(screen.getByText('content'))

		expect(onOpenChange).not.toHaveBeenCalled()

		fireEvent.click(backdrop())

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('keeps a modal overlay with backdrop={false} open when dismissOnBackdrop=false', () => {
		const onOpenChange = vi.fn()

		const onClick = vi.fn()

		renderUI(
			<Overlay
				open
				backdrop={false}
				dismissOnBackdrop={false}
				onOpenChange={onOpenChange}
				onClick={onClick}
			>
				<span>content</span>
			</Overlay>,
		)

		fireEvent.click(overlayRoot())

		expect(onOpenChange).not.toHaveBeenCalled()

		// The caller's own handler on the root still runs.
		expect(onClick).toHaveBeenCalledOnce()
	})

	// An overlay fixed to the viewport dims the page with a filter, not with a
	// scrim (`core/overlay/base.ts`).
	it('dims the page outside the overlay, and paints no scrim', () => {
		const page = attach(document.createElement('main'))

		renderUI(
			<Overlay open onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(page).toHaveAttribute('data-page-dim', 'flat')

		expect(backdrop().className).toBe('absolute inset-0')

		expect(overlayRoot()).not.toHaveAttribute('data-page-dim')
	})

	it('dims the page at the glass strength for a glass surface', () => {
		const page = attach(document.createElement('main'))

		renderUI(
			<Overlay open surface="glass" onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(page).toHaveAttribute('data-page-dim', 'glass')
	})

	it('dims no page with backdrop={false}', () => {
		const page = attach(document.createElement('main'))

		renderUI(
			<Overlay open backdrop={false} onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(page).not.toHaveAttribute('data-page-dim')
	})

	it('takes the mark off after the exit', async () => {
		const page = attach(document.createElement('main'))

		const { rerender } = renderUI(
			<Overlay open onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		rerender(
			<Overlay open={false} onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		await waitFor(() => expect(page).not.toHaveAttribute('data-page-dim'))
	})

	it('paints the scrim of an overlay in a container, and dims no page', () => {
		const page = attach(document.createElement('main'))

		const container = attach(document.createElement('div'))

		renderUI(
			<Overlay open container={container} surface="glass" onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(backdrop().className).toBe(k({ scoped: true, surface: 'glass' }).backdrop)

		expect(page).not.toHaveAttribute('data-page-dim')
	})

	it('dims the page through the backdrop with dim="backdrop"', () => {
		const page = attach(document.createElement('main'))

		const overlay = (surface: 'flat' | 'glass') => (
			<Overlay open dim="backdrop" surface={surface} onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>
		)

		const { rerender } = renderUI(overlay('flat'))

		expect(backdrop()).toHaveAttribute('data-backdrop-dim', 'flat')

		rerender(overlay('glass'))

		expect(backdrop()).toHaveAttribute('data-backdrop-dim', 'glass')

		expect(page).not.toHaveAttribute('data-page-dim')
	})

	// The viewer of a Lightbox is an overlay with no backdrop. It paints over the page
	// and does not dim it, so the lower overlay keeps the dim of its backdrop.
	it.each([
		['keeps the dim on the backdrop under an overlay that does not dim the page', false],
		['gives the dim to the page under an overlay that dims it too', true],
	])('%s', (_, dims) => {
		const page = attach(document.createElement('main'))

		const stack = (open: boolean) => (
			<>
				<Overlay open dim="backdrop" onOpenChange={() => {}}>
					<span>lower</span>
				</Overlay>
				<Overlay open={open} backdrop={dims} onOpenChange={() => {}}>
					<span>upper</span>
				</Overlay>
			</>
		)

		const { rerender } = renderUI(stack(false))

		const lower = backdrop()

		rerender(stack(true))

		expect(screen.getByText('upper')).toBeInTheDocument()

		expect(page.hasAttribute('data-page-dim')).toBe(dims)

		expect(lower.hasAttribute('data-backdrop-dim')).toBe(!dims)
	})

	// A Dialog over a Sheet: the page is dim once, at the strongest strength,
	// and the lower overlay is dim under the upper one.
	it('dims the page at the strongest strength of the open overlays', () => {
		const page = attach(document.createElement('main'))

		const { rerender } = renderUI(
			<>
				<Overlay open onOpenChange={() => {}}>
					<span>lower</span>
				</Overlay>
				<Overlay open surface="glass" onOpenChange={() => {}}>
					<span>upper</span>
				</Overlay>
			</>,
		)

		expect(page).toHaveAttribute('data-page-dim', 'glass')

		const lower = screen.getByText('lower').closest('[data-slot="overlay"]')

		expect(lower?.closest('[data-page-dim]')).toHaveAttribute('data-page-dim', 'glass')

		rerender(
			<>
				<Overlay open onOpenChange={() => {}}>
					<span>lower</span>
				</Overlay>
				<Overlay open={false} surface="glass" onOpenChange={() => {}}>
					<span>upper</span>
				</Overlay>
			</>,
		)

		expect(page).toHaveAttribute('data-page-dim', 'flat')
	})

	// The overlay moves the focus in after the commit, so the case waits for it.
	// A menu can give the focus back to its trigger as the overlay opens from it.
	it('takes the focus from a control of the page that got it after the open', async () => {
		function Trigger() {
			const ref = useRef<HTMLButtonElement>(null)

			useLayoutEffect(() => {
				queueMicrotask(() => ref.current?.focus())
			}, [])

			return (
				<button ref={ref} type="button">
					Trigger
				</button>
			)
		}

		renderUI(
			<>
				<Trigger />

				<Overlay open onOpenChange={() => {}}>
					Body
				</Overlay>
			</>,
		)

		await waitFor(() => expect(getSlot(document.body, 'overlay')).toHaveFocus())
	})

	it('moves focus to initialFocus when modal', async () => {
		const outside = attach(document.createElement('button'))

		outside.focus()

		const inside = createRef<HTMLButtonElement>()

		renderUI(
			<Overlay open initialFocus={() => inside.current} onOpenChange={() => {}}>
				<button ref={inside} type="button">
					inside
				</button>
			</Overlay>,
		)

		await waitFor(() => expect(document.activeElement).toBe(inside.current))
	})

	// React focuses an `autoFocus` control in the commit, before the overlay
	// reads the focus. That focus is in the overlay, so it stays.
	it('keeps the focus of an autoFocus control in the overlay at the open', async () => {
		const outside = attach(document.createElement('button'))

		outside.focus()

		renderUI(
			<Overlay open onOpenChange={() => {}}>
				{/* biome-ignore lint/a11y/noAutofocus: the case under test */}
				<input aria-label="Name" autoFocus />
			</Overlay>,
		)

		const input = screen.getByRole('textbox', { name: 'Name' })

		expect(input).toHaveFocus()

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(input).toHaveFocus()
	})

	it('does not steal focus when modal=false', () => {
		const outside = attach(document.createElement('button'))

		outside.focus()

		const inside = createRef<HTMLButtonElement>()

		renderUI(
			<Overlay open modal={false} initialFocus={() => inside.current} onOpenChange={() => {}}>
				<button ref={inside} type="button">
					inside
				</button>
			</Overlay>,
		)

		expect(document.activeElement).toBe(outside)
	})

	it('does not lock body scroll when modal=false', () => {
		renderUI(
			<Overlay open modal={false} onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(document.body.style.overflow).toBe('')
	})

	// The backdrop of an overlay fixed to the viewport stays, with no paint, as
	// the measure of the largest viewport.
	it('paints no backdrop and disables wrapper pointer events when modal=false', () => {
		renderUI(
			<Overlay open modal={false} onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(backdrop().className).toBe('absolute inset-0')

		expect(document.querySelector('[data-page-dim]')).toBeNull()

		const overlay = overlayRoot()

		expect(overlay.className).toContain('pointer-events-none')
	})

	it('renders a backdrop without modality when modal=false and backdrop is set', () => {
		renderUI(
			<Overlay open modal={false} backdrop onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(document.querySelector('[data-slot="overlay-backdrop"]')).not.toBeNull()

		// The wrapper stays pointer-events-none, so the backdrop never intercepts
		// a press and the page behind remains interactive.
		const overlay = overlayRoot()

		expect(overlay.className).toContain('pointer-events-none')

		// Backdrop is decoupled from modality: no focus trap, no scroll lock.
		expect(document.body.style.overflow).toBe('')
	})

	it('does not dismiss on a pointer press inside the panel when modal=false', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Overlay open modal={false} onOpenChange={onOpenChange}>
				<button type="button">inside</button>
			</Overlay>,
		)

		fireEvent.pointerDown(screen.getByRole('button', { name: 'inside' }))

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	// Outside-press dismissal reads the panel through the overlay's own ref. A
	// consumer ref must join it, or no press ever dismisses.
	it('dismisses on a press outside when a consumer holds a ref', () => {
		const onOpenChange = vi.fn()

		const ref = createRef<HTMLDivElement>()

		renderUI(
			<Overlay open modal={false} onOpenChange={onOpenChange} ref={ref}>
				<span>content</span>
			</Overlay>,
		)

		expect(ref.current?.dataset.slot).toBe('overlay')

		fireEvent.pointerDown(document.body)

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('still dismisses on Escape when modal=false', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Overlay open modal={false} onOpenChange={onOpenChange}>
				<span>content</span>
			</Overlay>,
		)

		fireEvent.keyDown(document, { key: 'Escape' })

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('renders into a scoped container when one is provided', () => {
		const host = attach(document.createElement('div'))

		host.style.position = 'relative'

		renderUI(
			<Overlay open container={host} onOpenChange={() => {}}>
				<span>scoped content</span>
			</Overlay>,
		)

		const overlay = getSlot(host, 'overlay')

		expect(overlay.className).toContain('absolute')

		// Scoped overlays do not apply the body scroll lock.
		expect(document.body.style.overflow).toBe('')
	})

	// Overlay writes `inert` to the root of a closed overlay for the exit. The
	// mocked `AnimatePresence` removes the node in the commit that closes it, so
	// the motion project of the browser suite reads that write
	// (`browser/motion/overlay-exit-inert.test.tsx`). These cases hold the open half.
	it('leaves the root of an open overlay free to take input', () => {
		renderUI(
			<Overlay open onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(overlayRoot()).not.toHaveAttribute('inert')
	})

	it('keeps the inert prop of the caller on an open overlay', () => {
		const overlay = (inert: boolean) => (
			<Overlay open inert={inert} onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>
		)

		const { rerender } = renderUI(overlay(true))

		const root = overlayRoot()

		expect(root).toHaveAttribute('inert')

		rerender(overlay(false))

		expect(root).not.toHaveAttribute('inert')
	})
})

describe('the dim that no panel moves in', () => {
	it('is whole at once in an overlay with no panel', () => {
		const page = attach(document.createElement('main'))

		renderUI(
			<Overlay open onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(page).toHaveAttribute('data-page-dim', 'flat')

		expect(isUnderEnteringOverlay(page)).toBe(false)
	})

	it('follows a change of the surface', () => {
		const page = attach(document.createElement('main'))

		const overlay = (surface: 'flat' | 'glass') => (
			<Overlay open onOpenChange={() => {}} surface={surface}>
				<span>content</span>
			</Overlay>
		)

		const { rerender } = renderUI(overlay('flat'))

		rerender(overlay('glass'))

		expect(page).toHaveAttribute('data-page-dim', 'glass')
	})

	it('is whole at once when it comes after the arrival of the panel', async () => {
		const page = attach(document.createElement('main'))

		const onOpenComplete = vi.fn()

		const sheet = (backdrop: boolean) => (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel aria-label="Panel" backdrop={backdrop} onOpenComplete={onOpenComplete}>
					Body
				</SheetPanel>
			</Sheet>
		)

		const { rerender } = renderUI(sheet(false))

		await waitFor(() => expect(onOpenComplete).toHaveBeenCalled())

		rerender(sheet(true))

		expect(page).toHaveAttribute('data-page-dim', 'flat')

		expect(isUnderEnteringOverlay(page)).toBe(false)
	})
})

describe('useOverlayLayer', () => {
	// The enter of a panel can end in the frame after a close. The mock of Motion
	// removes a closed overlay at once, so the case drives the hook.
	it('keeps a leaving layer from Escape when its backdrop arrives after the close', () => {
		const close = vi.fn()

		const panel = document.createElement('div')

		const node = () => panel

		const { result, rerender } = renderHook(
			({ open }: { open: boolean }) =>
				useOverlayLayer({
					open,
					present: true,
					modal: true,
					backdrop: true,
					travels: true,
					dismissOnBackdrop: true,
					container: null,
					node,
					initialFocus: undefined,
					close,
				}),
			{ initialProps: { open: true } },
		)

		rerender({ open: false })

		act(() => result.current.arrive())

		fireEvent.keyDown(document, { key: 'Escape' })

		expect(close).not.toHaveBeenCalled()
	})
})
