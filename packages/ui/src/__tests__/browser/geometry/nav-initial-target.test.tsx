import { describe, expect, it } from 'vitest'
import { Nav, NavBar, NavItem, NavList } from '../../../components/nav'
import { getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/** The names of the items of the nav. */
const NAMES = Array.from({ length: 30 }, (_, index) => `Section ${index + 1}`)

/** The items of the nav, with `current` as the current item at the mount. */
const items = (current: string) =>
	NAMES.map((name) => (
		<NavItem key={name} current={name === current}>
			{name}
		</NavItem>
	))

/** A bar in a box of 300 px, with `current` as the current item. */
const barItems = (current: string) => (
	<div style={{ width: 300 }}>
		<NavBar>
			<NavList>{items(current)}</NavList>
		</NavBar>
	</div>
)

/** Renders a bar with `current` as the current item at the mount. */
const bar = (current: string) => renderUI(barItems(current))

/**
 * The item that is current at the mount is the initial scroll target of the
 * rail of a `NavBar` (`scroll-initial-target`). Its snap alignment puts it in
 * the center of the view at the first layout, with no script. The rail has no
 * snap type.
 */
describe('the initial scroll target of NavItem (real browser)', () => {
	it('puts an item in the middle of the bar in the center of the view', () => {
		const { container } = bar('Section 15')

		const rail = getSlot(container, 'nav-bar-rail')

		const box = rail.getBoundingClientRect()

		const rect = screen.getByRole('button', { name: 'Section 15' }).getBoundingClientRect()

		expect(rail.scrollLeft).toBeGreaterThan(0)

		expect(rect.left + rect.width / 2).toBeNear(box.left + box.width / 2, HALF_PIXEL)

		expect(getComputedStyle(rail).scrollSnapType).toBe('none')
	})

	it('stops an item near the start of the bar at the start', () => {
		const { container } = bar('Section 2')

		expect(getSlot(container, 'nav-bar-rail').scrollLeft).toBe(0)
	})

	it('scrolls the bar to an item that becomes current later', () => {
		const { container, rerender } = bar('Section 1')

		rerender(barItems('Section 25'))

		const box = getSlot(container, 'nav-bar-rail').getBoundingClientRect()

		const rect = screen.getByRole('button', { name: 'Section 25' }).getBoundingClientRect()

		expect(rect.left).toBeGreaterThanOrEqual(box.left)

		expect(rect.right).toBeLessThanOrEqual(box.right + HALF_PIXEL)
	})

	it('does not scroll a box that holds a nav outside a bar', () => {
		const { container } = renderUI(
			<div style={{ height: 200, overflowY: 'auto' }}>
				<Nav>
					<NavList>{items('Section 25')}</NavList>
				</Nav>
			</div>,
		)

		// The nav does not own the box, so the item is not a target there, and no
		// script scrolls at the mount.
		expect(getSlot(container, 'nav').parentElement?.scrollTop).toBe(0)
	})
})
