import { useEffect } from 'react'
import { describe, expect, it } from 'vitest'
import { Toast, ToastProvider, useToast } from '../../../components/toast'
import type { ToastContextValue } from '../../../components/toast/context'
import { act, present, renderUI, screen, waitFor } from '../../helpers'
import { sampleWindow } from '../helpers/sample'

/** The edge of the viewport that the stack is on. */
const EDGES = ['top', 'bottom'] as const

/**
 * Real-browser check of a toast that enters and whose time is up, for a reader
 * who asks for reduced motion (WCAG 2.3.3). The toast fades in with no slide. It
 * fades out at its full size, and its neighbor goes to its new place in one step.
 * `../floating-motion/toast-reused-exit.test.tsx` holds the collapse with full
 * motion.
 */
describe('toast under reduced motion (real browser)', () => {
	function renderToasts(edge: (typeof EDGES)[number]): ToastContextValue {
		let api = {} as ToastContextValue

		function Api() {
			const value = useToast()

			useEffect(() => {
				api = value
			}, [value])

			return null
		}

		renderUI(
			<ToastProvider>
				<Api />
				<Toast position={edge} />
			</ToastProvider>,
		)

		return api
	}

	const item = (title: string) => present(screen.getByText(title).closest('li'), title)

	it.each(EDGES)('enters with no slide at the %s edge', async (edge) => {
		const api = renderToasts(edge)

		act(() => {
			api.toast({ title: 'Enters', duration: Infinity })
		})

		const card = present(item('Enters').firstElementChild, 'the card')

		const frames = await sampleWindow(
			() => ({
				top: Math.round(card.getBoundingClientRect().top),
				opacity: Number(getComputedStyle(card).opacity),
			}),
			() => {},
		)

		expect(new Set(frames.map(({ top }) => top)).size).toBe(1)

		expect(frames.some(({ opacity }) => opacity > 0 && opacity < 1)).toBe(true)

		expect(frames.at(-1)?.opacity).toBe(1)
	})

	it.each(EDGES)('fades the toast and slides no neighbor at the %s edge', async (edge) => {
		const api = renderToasts(edge)

		// The newer toast is at the edge, so the older toast moves when it leaves.
		act(() => {
			api.toast({ id: 'stays', title: 'Stays', duration: Infinity })
		})

		act(() => {
			api.toast({ id: 'leaves', title: 'Leaves', duration: 300 })
		})

		const leaving = item('Leaves')

		const staying = item('Stays')

		const height = Math.round(leaving.getBoundingClientRect().height)

		const start = staying.getBoundingClientRect().top

		const frames = await sampleWindow(
			() => ({
				// A toast that left the page has no box.
				height: leaving.isConnected ? leaving.getBoundingClientRect().height : null,
				opacity: leaving.isConnected ? Number(getComputedStyle(leaving).opacity) : null,
				top: staying.getBoundingClientRect().top,
			}),
			async () => waitFor(() => expect(leaving.isConnected).toBe(false)),
		)

		const heights = frames.flatMap((frame) =>
			frame.height === null ? [] : Math.round(frame.height),
		)

		expect(new Set(heights)).toEqual(new Set([height]))

		// The toast fades, and does not go in one step.
		expect(frames.some(({ opacity }) => opacity !== null && opacity > 0 && opacity < 1)).toBe(true)

		const end = staying.getBoundingClientRect().top

		expect(end).not.toBeCloseTo(start, 0)

		// Each frame has the neighbor at its old place or at its new place.
		const between = frames.filter(
			({ top }) => Math.abs(top - start) > 0.5 && Math.abs(top - end) > 0.5,
		)

		expect(between).toEqual([])
	})
})
