import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { SidebarLayout } from '../../../layouts'
import { frames, getSlot, renderUI, screen } from '../../helpers'

/**
 * The header of the sidebar layout does not cover the outset focus ring of an
 * element below it. The ring (`sen.focus.ring`) goes 4 px out of its element.
 * The last 4 px of the gap below the header are a margin, so no box of the
 * header is at the top of the ring, in the drawer layout and in the inline
 * layout, and with a sticky header after a scroll.
 *
 * Rides the real browser because jsdom loads no stylesheet and lays nothing out.
 */

/** The reach of an outset focus ring out of its element: a 2 px offset and a 2 px outline. */
const RING = 4

function renderLayout() {
	renderUI(
		<SidebarLayout stickyHeader sidebar={<nav>Links</nav>} header="Title">
			<button type="button">First control</button>
			<div className="h-[3000px]" />
			<button type="button">Lower control</button>
			<div className="h-[3000px]" />
		</SidebarLayout>,
	)

	return getSlot(document.body, 'header')
}

/** The element at the top edge of the ring of `control`, at the center of its width. */
function hitAtRingTop(control: HTMLElement): Element | null {
	const box = control.getBoundingClientRect()

	return document.elementFromPoint(box.left + box.width / 2, box.top - RING + 0.5)
}

function itKeepsTheFirstRingClear() {
	it('does not cover the ring of the first body control', async () => {
		const header = renderLayout()

		await frames()

		const hit = hitAtRingTop(screen.getByRole('button', { name: 'First control' }))

		expect(hit).not.toBeNull()

		expect(header.contains(hit)).toBe(false)
	})
}

describe('sidebar layout header and the focus ring below lg (real browser)', () => {
	beforeAll(() => page.viewport(390, 664))

	itKeepsTheFirstRingClear()
})

describe('sidebar layout header and the focus ring from lg up (real browser)', () => {
	beforeAll(() => page.viewport(1100, 800))

	itKeepsTheFirstRingClear()

	it('does not cover the ring of a control that scrolls into view under the sticky header', async () => {
		const header = renderLayout()

		await frames()

		const lower = screen.getByRole('button', { name: 'Lower control' })

		// A jump to the control stops at the scroll padding of the scroller.
		lower.scrollIntoView({ block: 'start' })

		await frames()

		expect(getComputedStyle(header).position).toBe('sticky')

		expect(header.contains(hitAtRingTop(lower))).toBe(false)
	})
})
