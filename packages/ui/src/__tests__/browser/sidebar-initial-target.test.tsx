import { describe, expect, it } from 'vitest'
import {
	Sidebar,
	SidebarBody,
	SidebarItem,
	SidebarLabel,
	SidebarList,
} from '../../components/sidebar'
import { present, renderUI, screen } from '../helpers'

/** The names of the rows of the list. */
const NAMES = Array.from({ length: 40 }, (_, index) => `Page ${index + 1}`)

/** A sidebar in a box of 300 px, with `current` as the current row at the mount. */
const sidebar = (current: string) =>
	renderUI(
		<div style={{ height: 300, display: 'flex', flexDirection: 'column' }}>
			<Sidebar aria-label="Pages">
				<SidebarBody>
					<SidebarList aria-label="Pages">
						{NAMES.map((name) => (
							<SidebarItem key={name} current={name === current}>
								<SidebarLabel>{name}</SidebarLabel>
							</SidebarItem>
						))}
					</SidebarList>
				</SidebarBody>
			</Sidebar>
		</div>,
	)

/** The scroll container of `element`: the nearest ancestor whose content overflows on the y axis. */
function scroller(element: Element): HTMLElement {
	let node = element.parentElement

	while (
		node &&
		!(node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY))
	) {
		node = node.parentElement
	}

	return present(node, 'scroll container')
}

/**
 * The row that is current at the mount is the initial scroll target of the
 * sidebar (`scroll-initial-target`). Its snap alignment puts it in the center
 * of the view at the first layout. The sidebar has no snap type.
 */
describe('the initial scroll target of SidebarItem (real browser)', () => {
	it('puts a row in the middle of the list in the center of the view', () => {
		sidebar('Page 20')

		const row = screen.getByRole('button', { name: 'Page 20' })

		const view = scroller(row)

		const box = view.getBoundingClientRect()

		const rect = row.getBoundingClientRect()

		expect(view.scrollTop).toBeGreaterThan(0)

		expect(Math.abs(rect.top + rect.height / 2 - (box.top + box.height / 2))).toBeLessThanOrEqual(1)

		expect(getComputedStyle(view).scrollSnapType).toBe('none')
	})

	it('stops a row near the start of the list at the start', () => {
		sidebar('Page 2')

		const view = scroller(screen.getByRole('button', { name: 'Page 2' }))

		expect(view.scrollTop).toBe(0)
	})
})
