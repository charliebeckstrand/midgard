import type { RefObject } from 'react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import type { Mount } from '../../primitives/mount'
import { useMountViewportHold } from '../../primitives/mount/use-mount-viewport-hold'
import { frames, renderUI, waitFor } from '../helpers'

/**
 * The margin of the viewport gate in a scroll box, such as a chat transcript.
 * The margin of the window does not widen a scroll box in it, so the content
 * mounted only at its first pixel in view. The observer reads real layout, so
 * the file runs in the real browser.
 */
describe('useMountViewportHold in a scroll box (real browser)', () => {
	const BOX = 300

	function Gate({ mount }: { mount: Exclude<Mount, 'always'> }) {
		const ref: RefObject<HTMLDivElement | null> = useRef(null)

		const { hold } = useMountViewportHold(ref, mount)

		return (
			<div ref={ref} data-testid="gate" style={{ height: 50 }}>
				{hold.present ? 'content' : 'fallback'}
			</div>
		)
	}

	/** Renders the gate at `top` px in the content of a scroll box. */
	function renderGate(mount: Exclude<Mount, 'always'>, top: number) {
		const { getByTestId } = renderUI(
			<div data-testid="box" style={{ height: BOX, overflowY: 'auto' }}>
				<div style={{ height: top }} />
				<Gate mount={mount} />
				<div style={{ height: 2000 }} />
			</div>,
		)

		return { box: getByTestId('box'), gate: getByTestId('gate') }
	}

	it('mounts the content within 200 px of the edge, and not before', async () => {
		const { box, gate } = renderGate('lazy', BOX + 500)

		await frames(3)

		expect(gate).toHaveTextContent('fallback')

		box.scrollTop = 350

		await waitFor(() => expect(gate).toHaveTextContent('content'))
	})

	it.each([
		['lazy', 'content'],
		['active', 'fallback'],
	] as const)('gives a %s box %s after the reader scrolls past it', async (mount, text) => {
		const { box, gate } = renderGate(mount, 0)

		await waitFor(() => expect(gate).toHaveTextContent('content'))

		box.scrollTop = 1000

		await frames(3)

		await waitFor(() => expect(gate).toHaveTextContent(text))
	})
})
