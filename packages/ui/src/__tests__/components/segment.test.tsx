import { describe, expect, it, vi } from 'vitest'
import { Segment, SegmentControl, SegmentItem } from '../../components/segment'
import { TabContent, TabContents } from '../../components/tabs'
import { ControlScope } from '../../primitives/control/context'
import { act, allBySlot, bySlot, fireEvent, renderUI, screen, setupUser } from '../helpers'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'

// Segment is a thin preset over <Tabs variant="segment">, so it renders the
// tab slots (tab-list / tab). With automatic activation it picks a value, so it
// takes the radio ARIA (radiogroup / radio / aria-checked). With manual
// activation it takes the tab ARIA (tablist / tab / aria-selected).

describe('Segment', () => {
	it('renders a control with no panels as a named radiogroup of radio items', () => {
		const { container } = renderUI(
			<Segment value="a">
				<SegmentControl aria-label="View mode">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const list = bySlot(container, 'tab-list')

		expect(list).toHaveRole('radiogroup')

		expect(list).toHaveAttribute('aria-label', 'View mode')

		expect(list).not.toHaveAttribute('aria-orientation')

		const items = allBySlot(container, 'tab')

		expect(items).toHaveLength(2)

		for (const item of items) {
			expect(item).toHaveRole('radio')

			expect(item).not.toHaveAttribute('aria-selected')

			expect(item).not.toHaveAttribute('aria-controls')
		}
	})

	it('renders a manual group with panels as a tablist of tabs', () => {
		const { container } = renderUI(
			<Segment activation="manual" value="a">
				<SegmentControl aria-label="View mode">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
				<TabContents>
					<TabContent value="a">Panel A</TabContent>
					<TabContent value="b">Panel B</TabContent>
				</TabContents>
			</Segment>,
		)

		expect(bySlot(container, 'tab-list')).toHaveRole('tablist')

		const [first, second] = allBySlot(container, 'tab')

		expect(first).toHaveRole('tab')

		expect(first).toHaveAttribute('aria-selected', 'true')

		expect(first).not.toHaveAttribute('aria-checked')

		expect(second).toHaveAttribute('aria-selected', 'false')
	})

	it.each([
		['automatic', 'radiogroup', 'radio'],
		['manual', 'tablist', 'tab'],
	] as const)(
		'keeps the server roles of %s activation after hydration',
		(activation, listRole, itemRole) => {
			const segment = (
				<Segment activation={activation} defaultValue="a">
					<SegmentControl aria-label="View mode">
						<SegmentItem value="a">A</SegmentItem>
						<SegmentItem value="b">B</SegmentItem>
					</SegmentControl>
					<TabContents>
						<TabContent value="a">Panel A</TabContent>
						<TabContent value="b">Panel B</TabContent>
					</TabContents>
				</Segment>
			)

			// The prop decides the roles, so the server markup has them.
			const markup = serverMarkup(segment)

			expect(bySlot(markup, 'tab-list')).toHaveRole(listRole)

			const { container, onRecoverableError } = hydrateServerRender(segment)

			expect(onRecoverableError).not.toHaveBeenCalled()

			// The roles stay after hydration.
			expect(bySlot(container, 'tab-list')).toHaveRole(listRole)

			for (const item of allBySlot(container, 'tab')) expect(item).toHaveRole(itemRole)
		},
	)

	it('marks the selected item with aria-checked, data-current, and the tab stop', () => {
		const { container } = renderUI(
			<Segment value="b">
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const [first, second] = allBySlot(container, 'tab')

		expect(first).toBeUnchecked()

		expect(first).not.toHaveAttribute('data-current')

		expect(first).toHaveAttribute('tabindex', '-1')

		expect(second).toBeChecked()

		expect(second).toHaveAttribute('data-current', '')

		expect(second).toHaveAttribute('tabindex', '0')
	})

	it('calls onValueChange when a segment item is clicked', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Segment value="a" onValueChange={onValueChange}>
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		fireEvent.click(allBySlot(container, 'tab')[1] as HTMLElement)

		expect(onValueChange).toHaveBeenCalledWith('b')
	})

	it('does not call onValueChange for disabled segment items', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Segment value="a" onValueChange={onValueChange}>
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b" disabled>
						B
					</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const disabledItem = allBySlot(container, 'tab')[1] as HTMLButtonElement

		expect(disabledItem).toBeDisabled()

		fireEvent.click(disabledItem)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('works as uncontrolled with defaultValue', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Segment defaultValue="a" onValueChange={onValueChange}>
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const items = allBySlot(container, 'tab')

		expect(items[0]).toBeChecked()

		fireEvent.click(items[1] as HTMLElement)

		expect(onValueChange).toHaveBeenCalledWith('b')
	})
})

describe('Segment keyboard navigation', () => {
	const item = (name: string) => screen.getByRole('radio', { name })

	it('moves focus across items with arrows, skipping the disabled one', async () => {
		const user = setupUser()

		renderUI(
			<Segment value="a">
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b" disabled>
						B
					</SegmentItem>
					<SegmentItem value="c">C</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		act(() => item('A').focus())

		await user.keyboard('{ArrowRight}')

		expect(item('C')).toHaveFocus()

		await user.keyboard('{Home}')

		expect(item('A')).toHaveFocus()
	})

	// A group of radios selects the item that an arrow key focuses.
	it('selects the item that an arrow key focuses in a group with no panels', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<Segment defaultValue="a" onValueChange={onValueChange}>
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		act(() => item('A').focus())

		await user.keyboard('{ArrowRight}')

		expect(item('B')).toHaveFocus()

		expect(item('B')).toBeChecked()

		expect(item('B')).toHaveAttribute('tabindex', '0')

		expect(onValueChange).toHaveBeenCalledWith('b')
	})

	// A radio group takes the arrow keys of the two axes, as native radios do.
	it('steps with the vertical arrow keys too in a group with no panels', async () => {
		const user = setupUser()

		renderUI(
			<Segment defaultValue="a">
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
					<SegmentItem value="c">C</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		act(() => item('A').focus())

		await user.keyboard('{ArrowDown}')

		expect(item('B')).toBeChecked()

		await user.keyboard('{ArrowUp}{ArrowUp}')

		expect(item('C')).toHaveFocus()

		expect(item('C')).toBeChecked()

		await user.keyboard('{ArrowDown}')

		expect(item('A')).toBeChecked()
	})

	// A tab list with panels activates a tab by a press, not by focus.
	it('moves only the focus in a manual group with panels', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<Segment activation="manual" defaultValue="a" onValueChange={onValueChange}>
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
				<TabContents>
					<TabContent value="a">Panel A</TabContent>
					<TabContent value="b">Panel B</TabContent>
				</TabContents>
			</Segment>,
		)

		const tab = (name: string) => screen.getByRole('tab', { name })

		act(() => tab('A').focus())

		await user.keyboard('{ArrowRight}')

		expect(tab('B')).toHaveFocus()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	// A pick that shows a view or writes the address waits for Enter or Space.
	it('keeps the tab roles and moves only the focus with manual activation', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<Segment defaultValue="a" activation="manual" onValueChange={onValueChange}>
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		expect(screen.getByRole('tablist', { name: 'View' })).toBeInTheDocument()

		const tab = (name: string) => screen.getByRole('tab', { name })

		act(() => tab('A').focus())

		await user.keyboard('{ArrowRight}')

		expect(tab('B')).toHaveFocus()

		expect(onValueChange).not.toHaveBeenCalled()

		await user.keyboard('{Enter}')

		expect(onValueChange).toHaveBeenCalledWith('b')

		expect(tab('B')).toHaveAttribute('aria-selected', 'true')
	})

	it('does not give its manual activation to a Segment inside it', () => {
		renderUI(
			<Segment defaultValue="a" activation="manual">
				<SegmentControl aria-label="View">
					<SegmentItem value="a">A</SegmentItem>
					<SegmentItem value="b">B</SegmentItem>
				</SegmentControl>
				<Segment defaultValue="x">
					<SegmentControl aria-label="Scale">
						<SegmentItem value="x">X</SegmentItem>
						<SegmentItem value="y">Y</SegmentItem>
					</SegmentControl>
				</Segment>
			</Segment>,
		)

		expect(screen.getByRole('tablist', { name: 'View' })).toBeInTheDocument()

		expect(screen.getByRole('radiogroup', { name: 'Scale' })).toBeInTheDocument()
	})
})

describe('Segment in a locked scope', () => {
	it('keeps an item live by default, and locks a lockable item', () => {
		const onValueChange = vi.fn()

		renderUI(
			<ControlScope locked>
				<Segment value="a" onValueChange={onValueChange}>
					<SegmentControl aria-label="View">
						<SegmentItem value="a">A</SegmentItem>
						<SegmentItem value="b">B</SegmentItem>
						<SegmentItem value="c" lockable>
							C
						</SegmentItem>
					</SegmentControl>
				</Segment>
			</ControlScope>,
		)

		const b = screen.getByRole('radio', { name: 'B' })

		const c = screen.getByRole('radio', { name: 'C' })

		expect(b).not.toHaveAttribute('aria-disabled')

		expect(c).toHaveAttribute('aria-disabled', 'true')

		fireEvent.click(c)

		expect(onValueChange).not.toHaveBeenCalled()

		fireEvent.click(b)

		expect(onValueChange).toHaveBeenCalledWith('b')
	})
})
