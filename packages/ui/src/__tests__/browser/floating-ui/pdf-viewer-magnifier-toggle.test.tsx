import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { PdfViewer } from '../../../components/pdf-viewer'
import type { ResolvedMagnifier } from '../../../components/pdf-viewer/use-pdf-viewer-magnifier'
import { usePdfViewerMagnifier } from '../../../components/pdf-viewer/use-pdf-viewer-magnifier'
import { SCROLL_SETTLE_MS } from '../../../hooks/use-hover-across-scroll'
import { bySlot, fireEvent, getSlot, present, renderUI, screen, waitFor } from '../../helpers'
import { whitePage } from '../helpers/pdf-viewer'
import { settledRect } from '../helpers/sample'
import { pause } from '../helpers/wall-clock'

/**
 * The page frame is the reference of the lens. A toggle of the loupe can detach the frame from
 * floating-ui and attach it again. After the toggle, a dwell at the same point must place the
 * lens where it was before.
 */

const SETTINGS: ResolvedMagnifier = { zoom: 2.5, size: 'md', delay: 0 }

function Loupe() {
	const [on, setOn] = useState(true)

	const magnifier = usePdfViewerMagnifier(on ? SETTINGS : null)

	return (
		<>
			<div
				data-testid="page"
				ref={magnifier.setReference}
				{...magnifier.referenceProps}
				style={{ position: 'fixed', left: 40, top: 40, width: 400, height: 400 }}
			/>
			<button
				type="button"
				onClick={() => setOn((prev) => !prev)}
				style={{ position: 'fixed', left: 40, top: 480 }}
			>
				Loupe
			</button>
			{magnifier.open && (
				<div
					data-testid="lens"
					ref={magnifier.setFloating}
					{...magnifier.floatingProps}
					style={{ ...magnifier.floatingStyles, width: 80, height: 80 }}
				/>
			)}
		</>
	)
}

/** Rests the mouse on the page at one point, and gives the placed lens. */
async function dwell() {
	await userEvent.hover(screen.getByTestId('page'), { position: { x: 120, y: 160 } })

	const lens = await waitFor(() => screen.getByTestId('lens'))

	return (await settledRect(lens)).getBoundingClientRect()
}

describe('PdfViewer magnifier over a toggle of the loupe (real browser)', () => {
	it('places the lens at the same point after the loupe turns off and on', async () => {
		renderUI(<Loupe />)

		const before = await dwell()

		// Beside the cursor at x 160, not past the right edge of the page at x 440.
		expect(before.left).toBeLessThan(440)

		const loupe = screen.getByRole('button', { name: 'Loupe' })

		await userEvent.click(loupe)

		await waitFor(() => expect(screen.queryByTestId('lens')).toBeNull())

		await userEvent.click(loupe)

		const after = await dwell()

		expect({ left: after.left, top: after.top }).toEqual({ left: before.left, top: before.top })
	})

	/*
	 * A keyboard toggle does not move the pointer, so the page gets no leave while the loupe is
	 * off. The pointer then moves away. The point that the lens held is stale, and turning the
	 * loupe on again must not paint it, at once or after a scroll.
	 */
	it('shows no lens at a stale point after a keyboard toggle under a resting pointer', async () => {
		renderUI(<Loupe />)

		await dwell()

		const loupe = screen.getByRole('button', { name: 'Loupe' })

		loupe.focus()

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.queryByTestId('lens')).toBeNull())

		await userEvent.hover(loupe)

		await userEvent.keyboard('{Enter}')

		await pause(SETTINGS.delay)

		expect(screen.queryByTestId('lens')).toBeNull()

		document.dispatchEvent(new Event('scroll'))

		await pause(SCROLL_SETTLE_MS)

		expect(screen.queryByTestId('lens')).toBeNull()
	})
})

/*
 * WCAG 1.4.13: the lens covers the page beside the pointer, so Escape must put it away without a
 * move of the pointer. A move starts a new dwell, and the lens comes back as it first arrived.
 */
describe('PdfViewer magnifier on Escape (real browser)', () => {
	it('closes the lens under a still pointer, and opens it again after a move', async () => {
		renderUI(<Loupe />)

		await dwell()

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByTestId('lens')).toBeNull())

		// The pointer has not moved, so nothing opens the lens again.
		await pause(50)

		expect(screen.queryByTestId('lens')).toBeNull()

		await userEvent.hover(screen.getByTestId('page'), { position: { x: 200, y: 200 } })

		await waitFor(() => screen.getByTestId('lens'))
	})
})

describe('PdfViewer magnifier over a pan with no delay (real browser)', () => {
	it('stays closed while the pointer moves in the pan, and comes back at rest', async () => {
		renderUI(<Loupe />)

		await dwell()

		const page = screen.getByTestId('page')

		document.dispatchEvent(new Event('scroll'))

		await waitFor(() => expect(screen.queryByTestId('lens')).toBeNull())

		document.dispatchEvent(new Event('scroll'))

		fireEvent.mouseMove(page, { clientX: 200, clientY: 220 })

		expect(screen.queryByTestId('lens')).toBeNull()

		await waitFor(() => screen.getByTestId('lens'))
	})
})

/*
 * A keyboard press resizes the page under a pointer that does not move. The stage of the lens
 * must take the new box of the page, or it stretches its copy of the page.
 */
describe('PdfViewer magnifier over a resize of the page (real browser)', () => {
	it.each(['Rotate', 'Zoom in'])(
		'keeps the lens on the box of the page after %s from the keyboard',
		async (name) => {
			const { container } = renderUI(
				<div style={{ width: 520, height: 620 }}>
					<PdfViewer
						pages={[{ id: 'a', src: whitePage(), width: 612, height: 792 }]}
						magnifier={{ delay: 'none' }}
					/>
				</div>,
			)

			const frame = getSlot(container, 'pdf-viewer-page-frame')

			await userEvent.hover(frame)

			const lens = await waitFor(() =>
				present(bySlot(document.body, 'pdf-viewer-magnifier'), 'the lens'),
			)

			const stage = present(lens.firstElementChild as HTMLElement | null, 'the stage of the lens')

			const before = frame.offsetHeight

			// A scroll of the document also locates the lens again, so the focus must not scroll.
			screen.getByRole('button', { name }).focus({ preventScroll: true })

			await userEvent.keyboard('{Enter}')

			await waitFor(() => expect(frame.offsetHeight).not.toBe(before))

			await waitFor(() =>
				expect([stage.offsetWidth, stage.offsetHeight]).toEqual([
					frame.offsetWidth,
					frame.offsetHeight,
				]),
			)
		},
	)
})
