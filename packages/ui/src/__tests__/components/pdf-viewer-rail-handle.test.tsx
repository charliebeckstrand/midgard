import { beforeEach, describe, expect, it } from 'vitest'
import type { PdfViewerPage } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import { BREAKPOINT_WIDTHS } from '../../utilities/responsive'
import {
	allBySlot,
	fireEvent,
	getSlot,
	renderUI,
	screen,
	stubMatchMedia,
	touchMoveCanceled,
} from '../helpers'

beforeEach(() => {
	// A wide viewport, so the thumbnails are a rail and not a Sheet.
	stubMatchMedia((query) => query === `(min-width: ${BREAKPOINT_WIDTHS.lg})`)
})

const pages: PdfViewerPage[] = [
	{ id: 'a', src: 'page-1.png', label: 'Page 1' },
	{ id: 'b', src: 'page-2.png', label: 'Page 2' },
	{ id: 'c', src: 'page-3.png', label: 'Page 3' },
]

function renderRail(dir?: 'rtl') {
	const { container } = renderUI(
		<div dir={dir}>
			<PdfViewer pages={pages} />
		</div>,
	)

	const rail = getSlot(container, 'pdf-viewer-sidebar')

	const handle = screen.getByRole('separator', { name: 'Resize thumbnails' })

	return { container, rail, handle }
}

/** The width that the handle wrote on the rail. */
function railWidth(rail: HTMLElement) {
	return rail.style.getPropertyValue('--pdf-viewer-rail')
}

describe('PdfViewer rail resize handle', () => {
	it('opens at the default width, and reports the bounds and the rail', () => {
		const { rail, handle } = renderRail()

		expect(handle).toHaveAttribute('aria-orientation', 'vertical')

		expect(handle).toHaveAttribute('aria-valuenow', '240')

		expect(handle).toHaveAttribute('aria-valuemin', '160')

		expect(handle).toHaveAttribute('aria-valuemax', '320')

		expect(handle).toHaveAttribute('aria-valuetext', '240 pixels')

		expect(handle).toControl(rail)

		expect(railWidth(rail)).toBe('240px')
	})

	it('steps the width with the arrow keys and PageUp and PageDown', () => {
		const { rail, handle } = renderRail()

		fireEvent.keyDown(handle, { key: 'ArrowRight' })

		expect(handle).toHaveAttribute('aria-valuenow', '248')

		fireEvent.keyDown(handle, { key: 'ArrowLeft' })
		fireEvent.keyDown(handle, { key: 'ArrowLeft' })

		expect(handle).toHaveAttribute('aria-valuenow', '232')

		fireEvent.keyDown(handle, { key: 'PageUp' })

		expect(handle).toHaveAttribute('aria-valuenow', '264')

		fireEvent.keyDown(handle, { key: 'PageDown' })

		expect(handle).toHaveAttribute('aria-valuenow', '232')

		expect(railWidth(rail)).toBe('232px')
	})

	it('sets the bounds with Home and End, and clamps a step to them', () => {
		const { rail, handle } = renderRail()

		fireEvent.keyDown(handle, { key: 'End' })

		expect(handle).toHaveAttribute('aria-valuenow', '320')

		fireEvent.keyDown(handle, { key: 'PageUp' })

		expect(handle).toHaveAttribute('aria-valuenow', '320')

		fireEvent.keyDown(handle, { key: 'Home' })

		expect(handle).toHaveAttribute('aria-valuenow', '160')

		fireEvent.keyDown(handle, { key: 'ArrowLeft' })

		expect(handle).toHaveAttribute('aria-valuenow', '160')

		expect(railWidth(rail)).toBe('160px')
	})

	// The rail moves focus between its tiles on Home and End, but only for a key from a tile. A
	// rail that took a key from any of its nodes would move focus off the handle here.
	it('keeps focus on the handle for a key that resizes', () => {
		const { container, handle } = renderRail()

		handle.focus()

		fireEvent.keyDown(handle, { key: 'Home' })

		expect(handle).toHaveFocus()

		fireEvent.keyDown(handle, { key: 'End' })

		expect(handle).toHaveFocus()

		expect(allBySlot(container, 'pdf-viewer-thumbnail')[0]).not.toHaveFocus()
	})

	it('leaves a key with a browser modifier to the browser', () => {
		const { handle } = renderRail()

		fireEvent.keyDown(handle, { key: 'ArrowRight', altKey: true })

		expect(handle).toHaveAttribute('aria-valuenow', '240')
	})

	it('mirrors the horizontal arrows in a right-to-left layout', () => {
		const { handle } = renderRail('rtl')

		fireEvent.keyDown(handle, { key: 'ArrowLeft' })

		expect(handle).toHaveAttribute('aria-valuenow', '248')
	})

	it('resizes the rail with a drag of the primary pointer, within the bounds', () => {
		const { rail, handle } = renderRail()

		fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, button: 0, clientX: 240 })

		expect(handle).toHaveAttribute('data-dragging')

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 280 })

		expect(handle).toHaveAttribute('aria-valuenow', '280')

		// A second pointer does not move the edge.
		fireEvent.pointerMove(handle, { pointerId: 2, clientX: 200 })

		expect(handle).toHaveAttribute('aria-valuenow', '280')

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 900 })

		expect(handle).toHaveAttribute('aria-valuenow', '320')

		fireEvent.pointerUp(handle, { pointerId: 1, clientX: 900 })

		// A browser fires this after `pointerup`. jsdom does not.
		fireEvent.lostPointerCapture(handle, { pointerId: 1 })

		expect(handle).not.toHaveAttribute('data-dragging')

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 200 })

		expect(railWidth(rail)).toBe('320px')
	})

	// Escape cancels the drag, and the rail gets the width of the start again. A
	// collapse and an open show that the parent keeps that width too.
	it('sets the width of the start again when Escape cancels a drag', () => {
		const { rail, handle } = renderRail()

		fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, button: 0, clientX: 240 })

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300 })

		expect(railWidth(rail)).toBe('300px')

		fireEvent.keyDown(window, { key: 'Escape' })

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(railWidth(rail)).toBe('240px')

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 200 })

		expect(railWidth(rail)).toBe('240px')

		fireEvent.click(screen.getByLabelText('Hide thumbnails'))

		fireEvent.click(screen.getByLabelText('Show thumbnails'))

		expect(railWidth(rail)).toBe('240px')
	})

	it('keeps the drag on its pointer when a second primary pointer presses', () => {
		const { handle } = renderRail()

		fireEvent.pointerDown(handle, {
			pointerId: 1,
			pointerType: 'pen',
			isPrimary: true,
			button: 0,
			clientX: 240,
		})

		// A pen drags once it moves along the x axis past the slop of a tap.
		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 260 })

		expect(handle).toHaveAttribute('aria-valuenow', '260')

		// The first touch of a resting palm is primary too.
		fireEvent.pointerDown(handle, {
			pointerId: 2,
			pointerType: 'touch',
			isPrimary: true,
			button: 0,
			clientX: 400,
		})

		fireEvent.pointerMove(handle, { pointerId: 2, clientX: 200 })

		expect(handle).toHaveAttribute('aria-valuenow', '260')

		fireEvent.lostPointerCapture(handle, { pointerId: 2 })

		expect(handle).toHaveAttribute('data-dragging')

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 280 })

		expect(handle).toHaveAttribute('aria-valuenow', '280')
	})

	it('drags with a finger only when it moves along the x axis, and leaves a vertical swipe to the page', () => {
		const { handle } = renderRail()

		const finger = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 }

		fireEvent.pointerDown(handle, { ...finger, clientX: 240, clientY: 100 })

		// Inside the slop of a tap, the press moves nothing.
		fireEvent.pointerMove(handle, { ...finger, clientX: 248, clientY: 100 })

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(handle).toHaveAttribute('aria-valuenow', '240')

		// More along the y axis: the page pans, and the press ends.
		fireEvent.pointerMove(handle, { ...finger, clientX: 250, clientY: 130 })

		fireEvent.pointerMove(handle, { ...finger, clientX: 300, clientY: 130 })

		fireEvent.pointerUp(handle, { ...finger, clientX: 300, clientY: 130 })

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(handle).toHaveAttribute('aria-valuenow', '240')

		// More along the x axis: a drag that follows the finger from its press.
		fireEvent.pointerDown(handle, { ...finger, clientX: 240, clientY: 100 })

		fireEvent.pointerMove(handle, { ...finger, clientX: 260, clientY: 104 })

		expect(handle).toHaveAttribute('data-dragging')

		expect(handle).toHaveAttribute('aria-valuenow', '260')

		fireEvent.pointerUp(handle, { ...finger, clientX: 260, clientY: 104 })

		expect(handle).not.toHaveAttribute('data-dragging')
	})

	it('holds the page still while a finger drags, and moves nothing on a tap', () => {
		const { handle } = renderRail()

		const finger = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 }

		fireEvent.pointerDown(handle, { ...finger, clientX: 240, clientY: 100 })

		fireEvent.pointerUp(handle, { ...finger, clientX: 240, clientY: 100 })

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(handle).toHaveAttribute('aria-valuenow', '240')

		fireEvent.pointerDown(handle, { ...finger, clientX: 240, clientY: 100 })

		expect(touchMoveCanceled(handle)).toBe(false)

		fireEvent.pointerMove(handle, { ...finger, clientX: 270, clientY: 102 })

		expect(touchMoveCanceled(handle)).toBe(true)

		fireEvent.pointerUp(handle, { ...finger, clientX: 270, clientY: 102 })
	})

	// A pen has no implicit capture. A pen that leaves the thin handle while the
	// press waits must still send its release to the handle.
	it('captures a pen at the press, before the press drags', () => {
		const { handle } = renderRail()

		fireEvent.pointerDown(handle, {
			pointerId: 1,
			pointerType: 'pen',
			isPrimary: true,
			button: 0,
			clientX: 240,
		})

		expect(handle.hasPointerCapture(1)).toBe(true)

		expect(handle).not.toHaveAttribute('data-dragging')
	})

	it('mirrors the drag in a right-to-left layout', () => {
		const { handle } = renderRail('rtl')

		fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, button: 0, clientX: 500 })

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 460 })

		expect(handle).toHaveAttribute('aria-valuenow', '280')
	})

	it('ignores a press that is not a plain primary press', () => {
		const { handle } = renderRail()

		fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, button: 2, clientX: 240 })

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 280 })

		expect(handle).not.toHaveAttribute('data-dragging')

		expect(handle).toHaveAttribute('aria-valuenow', '240')
	})

	it('sets the default width again on a double-click', () => {
		const { handle } = renderRail()

		fireEvent.keyDown(handle, { key: 'Home' })

		fireEvent.doubleClick(handle)

		expect(handle).toHaveAttribute('aria-valuenow', '240')
	})

	it('keeps a drag that the second press of a double-click makes', () => {
		const { handle } = renderRail()

		fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, button: 0, clientX: 240 })

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300 })

		fireEvent.doubleClick(handle)

		expect(handle).toHaveAttribute('aria-valuenow', '300')
	})

	it('keeps the width when the rail collapses and opens again', () => {
		const { rail, handle } = renderRail()

		fireEvent.keyDown(handle, { key: 'Home' })

		fireEvent.click(screen.getByLabelText('Hide thumbnails'))

		fireEvent.click(screen.getByLabelText('Show thumbnails'))

		expect(railWidth(rail)).toBe('160px')
	})

	// The handle leaves the page, which cancels the drag, so the width of its start stays.
	it('sets the width of the start again when the rail becomes a Sheet during a drag', () => {
		const { rerender } = renderUI(<PdfViewer pages={pages} thumbnails="rail" />)

		const handle = screen.getByRole('separator', { name: 'Resize thumbnails' })

		fireEvent.pointerDown(handle, { pointerId: 1, isPrimary: true, button: 0, clientX: 240 })

		fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300 })

		rerender(<PdfViewer pages={pages} thumbnails="sheet" />)

		rerender(<PdfViewer pages={pages} thumbnails="rail" />)

		expect(screen.getByRole('separator', { name: 'Resize thumbnails' })).toHaveAttribute(
			'aria-valuenow',
			'240',
		)
	})

	// A narrow viewer shows the thumbnails in a Sheet, and the handle unmounts with the rail.
	it('keeps the width when the rail becomes a Sheet and then a rail again', () => {
		const { container, rerender } = renderUI(<PdfViewer pages={pages} thumbnails="rail" />)

		fireEvent.keyDown(screen.getByRole('separator', { name: 'Resize thumbnails' }), {
			key: 'End',
		})

		rerender(<PdfViewer pages={pages} thumbnails="sheet" />)

		expect(screen.queryByRole('separator', { name: 'Resize thumbnails' })).toBeNull()

		rerender(<PdfViewer pages={pages} thumbnails="rail" />)

		expect(screen.getByRole('separator', { name: 'Resize thumbnails' })).toHaveAttribute(
			'aria-valuenow',
			'320',
		)

		expect(railWidth(getSlot(container, 'pdf-viewer-sidebar'))).toBe('320px')
	})
})
