import type { ReactElement } from 'react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Calendar } from '../../../components/calendar'
import { ColumnPicker } from '../../../components/column-picker'
import { NavBar, NavItem, NavList } from '../../../components/nav'
import { Pagination, PaginationList, PaginationPage } from '../../../components/pagination'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { Sidebar, SidebarBody, SidebarItem, SidebarList } from '../../../components/sidebar'
import { Stepper, StepperStep, StepperTitle } from '../../../components/stepper'
import { Tree, TreeItem } from '../../../components/tree'
import { ChatList, ChatListItem } from '../../../modules/chat'
import { AppearanceProvider } from '../../../providers/appearance'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { fillAlpha, findAnimation, pressAndPause, readFade } from '../helpers/mark-fade'
import { sampleWindow } from '../helpers/sample'

/**
 * One frame of the mark: its inline transform and scale, whether it travels,
 * and its top left corner. The travel writes the transform, and the press dip
 * writes the scale.
 */
type MarkFrame = { transform: string; scale: string; traveling: boolean; left: number; top: number }

/** The frame of the mark of the document, or `null` while no mark shows. */
function readMark(): MarkFrame | null {
	const mark = document.querySelector<HTMLElement>('[data-slot="mark"]')

	if (mark === null) return null

	const { left, top } = mark.getBoundingClientRect()

	return {
		transform: mark.style.transform,
		scale: mark.style.scale,
		traveling: mark.hasAttribute('data-traveling'),
		left,
		top,
	}
}

/**
 * Asserts that the mark painted in each frame with no transform, no scale, and
 * no travel, and rests at `item`.
 */
function expectStillAt(frames: (MarkFrame | null)[], item: Element) {
	const painted = frames.filter((frame) => frame !== null)

	expect(painted.length).toBeGreaterThan(0)

	expect(
		painted.filter(
			({ transform, scale, traveling }) => transform !== '' || scale !== '' || traveling,
		),
	).toEqual([])

	expect(Math.abs((painted.at(-1)?.left ?? 0) - item.getBoundingClientRect().left)).toBeLessThan(1)
}

/** A segment of two items, with the motion of its mark off. */
function StillSegment() {
	return (
		<Segment defaultValue="overview">
			<SegmentControl aria-label="View" animate={false}>
				<SegmentItem value="overview">Overview</SegmentItem>
				<SegmentItem value="county">By county</SegmentItem>
			</SegmentControl>
		</Segment>
	)
}

/** A nav bar with the motion of its mark off, and a list that sets no `animate`. */
function StillBar() {
	const [current, setCurrent] = useState('Home')

	return (
		<NavBar aria-label="Main" animate={false}>
			<NavList>
				{['Home', 'About'].map((name) => (
					<NavItem key={name} current={current === name} onClick={() => setCurrent(name)}>
						{name}
					</NavItem>
				))}
			</NavList>
		</NavBar>
	)
}

/** Two items, `'one'` and `'two'`, of which a press makes one current. */
type HostProps = { current: string; pick: (name: string) => void }

const NAMES = ['one', 'two']

/** A node of the column picker. */
type Node = { id: string; label: string }

/**
 * Each other host of a `Mark` with `animate` off, and the label that a press
 * makes current.
 */
const HOSTS: [string, (props: HostProps) => ReactElement, string][] = [
	[
		'PaginationList',
		({ current, pick }) => (
			<Pagination>
				<PaginationList animate={false}>
					{NAMES.map((name) => (
						<PaginationPage key={name} current={current === name} onClick={() => pick(name)}>
							{name}
						</PaginationPage>
					))}
				</PaginationList>
			</Pagination>
		),
		'two',
	],
	[
		'Sidebar',
		({ current, pick }) => (
			<Sidebar
				aria-label="Pages"
				value={current}
				onValueChange={(next) => pick(next ?? '')}
				animate={false}
			>
				<SidebarBody>
					<SidebarList aria-label="Main">
						{NAMES.map((name) => (
							<SidebarItem key={name} value={name}>
								{name}
							</SidebarItem>
						))}
					</SidebarList>
				</SidebarBody>
			</Sidebar>
		),
		'two',
	],
	[
		'Stepper',
		({ current, pick }) => (
			<Stepper
				value={NAMES.indexOf(current)}
				onValueChange={(index) => pick(NAMES[index] ?? '')}
				orientation="horizontal"
				animate={false}
			>
				{NAMES.map((name, index) => (
					<StepperStep key={name} value={index}>
						<StepperTitle>{name}</StepperTitle>
					</StepperStep>
				))}
			</Stepper>
		),
		'two',
	],
	[
		'ChatList',
		({ current, pick }) => (
			<ChatList aria-label="Conversations" animate={false}>
				{NAMES.map((name) => (
					<ChatListItem
						key={name}
						title={name}
						current={current === name}
						onSelect={() => pick(name)}
					/>
				))}
			</ChatList>
		),
		'two',
	],
	[
		'Calendar',
		({ current, pick }) => (
			<Calendar
				aria-label="Due date"
				value={new Date(2025, 5, current === 'one' ? 15 : 20)}
				onValueChange={() => pick('two')}
				animate={false}
			/>
		),
		'20',
	],
	[
		'ColumnPicker',
		({ current, pick }) => (
			<ColumnPicker<Node>
				aria-label="Account access"
				items={NAMES.map((name) => ({ id: name, label: name }))}
				levels={[{ label: 'Companies' }, { label: 'Divisions' }]}
				getKey={(node) => node.id}
				getLabel={(node) => node.label}
				getChildren={() => [{ id: 'east', label: 'East' }]}
				getState={() => 'unchecked'}
				onToggle={() => {}}
				onToggleMany={() => {}}
				path={[current]}
				onPathChange={(path) => pick(path[0] ?? '')}
				animate={false}
			/>
		),
		'two',
	],
]

/** The host of a case, with its current item in state. */
function Host({ render }: { render: (props: HostProps) => ReactElement }) {
	const [current, setCurrent] = useState('one')

	return render({ current, pick: setCurrent })
}

/**
 * Real-Motion checks of `animate={false}` on the hosts of a `Mark`, and of
 * `mark={{ animate: 'none' }}` on `AppearanceProvider`. The mark of the new item paints
 * at its item in the first frame, with no travel, and a press takes no dip. `mark-travel.test.tsx` holds the travel with the default
 * `animate`.
 */
describe('Mark with animate off (real Motion)', () => {
	it('paints the mark at the new item with no travel', async () => {
		renderUI(<StillSegment />)

		await nextPaint()

		const target = screen.getByRole('radio', { name: 'By county' })

		const frames = await sampleWindow(readMark, () => userEvent.click(target))

		expectStillAt(frames, target)
	})

	// The control of the case below: with the motion on, a held press dips the
	// scale of the mark, and the release gives the scale back.
	it('dips the scale of the mark on a press while the motion is on', async () => {
		renderUI(
			<Segment defaultValue="overview">
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="county">By county</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		await nextPaint()

		const current = screen.getByRole('radio', { name: 'Overview' })

		current.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))

		// The spring leaves 1 and heads for 0.99, and the travel keeps the transform.
		await expect.poll(() => Number(readMark()?.scale || 1)).toBeLessThan(1)

		expect(readMark()?.transform).toBe('')

		current.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))

		await expect.poll(() => readMark()?.scale).toBe('')
	})

	it('takes no press dip', async () => {
		renderUI(<StillSegment />)

		await nextPaint()

		const current = screen.getByRole('radio', { name: 'Overview' })

		const frames = await sampleWindow(readMark, () => userEvent.click(current))

		expect(
			frames
				.map((frame) => `${frame?.transform ?? ''}${frame?.scale ?? ''}`)
				.filter((value) => value !== ''),
		).toEqual([])
	})

	it('gives the animate of a NavBar to a NavList that sets none', async () => {
		renderUI(<StillBar />)

		await nextPaint()

		const target = screen.getByText('About')

		const frames = await sampleWindow(readMark, () => userEvent.click(target))

		expectStillAt(frames, markHolder(target))
	})

	it("stops each mark under an AppearanceProvider whose mark animate is 'none'", async () => {
		renderUI(
			<AppearanceProvider mark={{ animate: 'none' }}>
				<Segment defaultValue="overview">
					<SegmentControl aria-label="View">
						<SegmentItem value="overview">Overview</SegmentItem>
						<SegmentItem value="county">By county</SegmentItem>
					</SegmentControl>
				</Segment>
			</AppearanceProvider>,
		)

		await nextPaint()

		const target = screen.getByRole('radio', { name: 'By county' })

		const frames = await sampleWindow(readMark, () => userEvent.click(target))

		expectStillAt(frames, target)
	})

	it.each(HOSTS)('moves the mark of %s at once, with no travel', async (_, render, label) => {
		renderUI(<Host render={render} />)

		await nextPaint()

		const start = readMark()

		const target = screen.getAllByText(label).at(-1)

		if (start === null || target === undefined) throw new Error(`No mark, or no item ${label}`)

		const frames = await sampleWindow(readMark, () => userEvent.click(target))

		const painted = frames.filter((frame) => frame !== null)

		expect(
			painted.filter(
				({ transform, scale, traveling }) => transform !== '' || scale !== '' || traveling,
			),
		).toEqual([])

		// The mark left its first item.
		const end = painted.at(-1)

		expect(end && [end.left, end.top]).not.toEqual([start.left, start.top])
	})

	it("dissolves with no travel under an AppearanceProvider whose mark animate is 'reduced'", async () => {
		renderUI(
			<AppearanceProvider mark={{ animate: 'reduced' }}>
				<Segment defaultValue="day">
					<SegmentControl aria-label="Range">
						<SegmentItem value="day">Day</SegmentItem>
						<SegmentItem value="year">Year</SegmentItem>
					</SegmentControl>
				</Segment>
			</AppearanceProvider>,
		)

		await nextPaint()

		const animations = await pressAndPause(screen.getByRole('radio', { name: 'Year' }))

		const { mark, copy } = readFade()

		if (mark === null || copy === null) throw new Error('No mark, or no copy of the mark that left')

		expect(mark.style.transform).toBe('')

		expect(mark).not.toHaveAttribute('data-traveling')

		findAnimation(animations, mark).currentTime = 0

		findAnimation(animations, copy).currentTime = 0

		expect(fillAlpha(mark)).toBe(0)

		expect(fillAlpha(copy)).toBe(1)
	})

	it('opens a Tree branch at once, with no height transition', async () => {
		renderUI(
			<Tree aria-label="Files" animate={false}>
				<TreeItem label="src">
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		await nextPaint()

		const heights = await sampleWindow(
			() => document.querySelector('[data-slot="tree-group"]')?.getBoundingClientRect().height ?? 0,
			() => userEvent.click(screen.getByRole('treeitem', { name: 'src' })),
		)

		const final = heights.at(-1) ?? 0

		expect(final).toBeGreaterThan(0)

		expect(heights.filter((height) => height > 0 && height !== final)).toEqual([])
	})

	it('shows a held branch that closed with animate on and opens with animate off', async () => {
		const files = (animate: boolean) => (
			<Tree aria-label="Files" mount="lazy" animate={animate}>
				<TreeItem label="src">
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>
		)

		const { rerender } = renderUI(files(true))

		const branch = screen.getByRole('treeitem', { name: 'src' })

		await userEvent.click(branch)

		await expect
			.poll(() => screen.getByRole('treeitem', { name: 'a.ts' }).getBoundingClientRect().height)
			.toBeGreaterThan(0)

		await userEvent.click(branch)

		await expect.poll(() => screen.queryByRole('treeitem', { name: 'a.ts' })).toBeNull()

		rerender(files(false))

		await userEvent.click(branch)

		await nextPaint()

		const group = document.querySelector<HTMLElement>('[data-slot="tree-group"]')

		expect(group?.getBoundingClientRect().height).toBeGreaterThan(0)

		expect(group && getComputedStyle(group).opacity).toBe('1')
	})
})

/** The element that holds the mark of `label`: the nearest ancestor with a mark. */
function markHolder(label: Element): Element {
	const item = label.closest(':has(> [data-slot="mark"])')

	if (item === null) throw new Error(`No mark for ${label.textContent}`)

	return item
}
