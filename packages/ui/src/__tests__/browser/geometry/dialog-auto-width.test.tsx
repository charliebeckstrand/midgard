import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { attach, getSlot, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A Dialog with `width="auto"` takes the width of its content. It is never
 * narrower than 18rem, and never wider than the width between its insets of
 * 1rem.
 */

const MIN = 288

const INSET = 16

function open(content: number, host: HTMLElement) {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel container={host} width="auto" footer={false} aria-label="Auto">
				<div data-testid="content" style={{ width: content }} />
			</DialogPanel>
		</Dialog>,
	)

	return getSlot(document.body, 'dialog')
}

function frame(width: number) {
	const host = attach(document.createElement('div'))

	host.className = 'relative h-96 overflow-hidden'

	host.style.width = `${width}px`

	return host
}

function gutter(panel: HTMLElement) {
	const style = getComputedStyle(panel)

	return Number.parseFloat(style.paddingInlineStart) + Number.parseFloat(style.paddingInlineEnd)
}

describe('Dialog with an auto width', () => {
	it('takes the width of its content, in the middle of the frame', async () => {
		const host = frame(800)

		const panel = open(360, host)

		await waitFor(() => {
			expect(panel.getBoundingClientRect().width).toBeNear(360 + gutter(panel), HALF_PIXEL)
		})

		const box = panel.getBoundingClientRect()

		const bounds = host.getBoundingClientRect()

		expect(box.left - bounds.left).toBeNear(bounds.right - box.right, HALF_PIXEL)
	})

	it('is never narrower than its minimum', async () => {
		const host = frame(800)

		const panel = open(40, host)

		await waitFor(() => {
			expect(panel.getBoundingClientRect().width).toBeNear(MIN, HALF_PIXEL)
		})
	})

	it('stops at its insets in a frame that is narrower than its minimum', async () => {
		const host = frame(260)

		const panel = open(40, host)

		await waitFor(() => {
			expect(panel.getBoundingClientRect().width).toBeNear(260 - 2 * INSET, HALF_PIXEL)
		})
	})

	it('stops at its insets with content that is wider than the frame', async () => {
		const host = frame(500)

		const panel = open(900, host)

		await waitFor(() => {
			expect(panel.getBoundingClientRect().width).toBeNear(500 - 2 * INSET, HALF_PIXEL)
		})
	})
})
