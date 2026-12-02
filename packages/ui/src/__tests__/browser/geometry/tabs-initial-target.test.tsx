import { describe, expect, it } from 'vitest'
import { Tab, TabList, Tabs } from '../../../components/tabs'
import { getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/** The values of the tabs of the row. */
const NAMES = Array.from({ length: 30 }, (_, index) => `Section ${index + 1}`)

/** A row of tabs in a box of 300 px, with `current` as the current tab at the mount. */
const tabs = (current: string) =>
	renderUI(
		<div style={{ width: 300 }}>
			<Tabs defaultValue={current}>
				<TabList aria-label="Sections">
					{NAMES.map((name) => (
						<Tab key={name} value={name}>
							{name}
						</Tab>
					))}
				</TabList>
			</Tabs>
		</div>,
	)

/**
 * The tab that is current at the mount is the initial scroll target of the
 * viewport of the list (`scroll-initial-target`). Its snap alignment puts it in
 * the center of the view at the first layout, with no script. The viewport has
 * no snap type.
 */
describe('the initial scroll target of Tab (real browser)', () => {
	it('puts a tab in the middle of the row in the center of the view', () => {
		const { container } = tabs('Section 15')

		const view = getSlot(container, 'tab-list-scroll')

		const box = view.getBoundingClientRect()

		const rect = screen.getByRole('tab', { name: 'Section 15' }).getBoundingClientRect()

		expect(view.scrollLeft).toBeGreaterThan(0)

		expect(rect.left + rect.width / 2).toBeNear(box.left + box.width / 2, HALF_PIXEL)

		expect(getComputedStyle(view).scrollSnapType).toBe('none')
	})

	it('stops a tab near the start of the row at the start', () => {
		const { container } = tabs('Section 2')

		expect(getSlot(container, 'tab-list-scroll').scrollLeft).toBe(0)
	})
})
