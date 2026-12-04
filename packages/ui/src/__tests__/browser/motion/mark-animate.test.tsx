import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { NavBar, NavItem, NavList } from '../../../components/nav'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { Tree, TreeItem } from '../../../components/tree'
import { AppearanceProvider } from '../../../providers/appearance'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleWindow } from '../helpers/sample'

/** One frame of the mark: its inline transform, whether it travels, and its left edge. */
type MarkFrame = { transform: string; traveling: boolean; left: number }

/** The frame of the mark of the document, or `null` while no mark shows. */
function readMark(): MarkFrame | null {
	const mark = document.querySelector<HTMLElement>('[data-slot="mark"]')

	return (
		mark && {
			transform: mark.style.transform,
			traveling: mark.hasAttribute('data-traveling'),
			left: mark.getBoundingClientRect().left,
		}
	)
}

/**
 * Asserts that the mark painted in each frame with no transform and no travel,
 * and rests at `item`.
 */
function expectStillAt(frames: (MarkFrame | null)[], item: Element) {
	const painted = frames.filter((frame) => frame !== null)

	expect(painted.length).toBeGreaterThan(0)

	expect(painted.filter(({ transform, traveling }) => transform !== '' || traveling)).toEqual([])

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

/**
 * Real-Motion checks of `animate={false}` on the hosts of a `Mark`, and of
 * `markMotion={false}` on `AppearanceProvider`. The mark of the new item paints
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

	it('takes no press dip', async () => {
		renderUI(<StillSegment />)

		await nextPaint()

		const current = screen.getByRole('radio', { name: 'Overview' })

		const frames = await sampleWindow(readMark, () => userEvent.click(current))

		expect(frames.map((frame) => frame?.transform ?? '').filter((value) => value !== '')).toEqual(
			[],
		)
	})

	it('gives the animate of a NavBar to a NavList that sets none', async () => {
		renderUI(<StillBar />)

		await nextPaint()

		const target = screen.getByText('About')

		const frames = await sampleWindow(readMark, () => userEvent.click(target))

		expectStillAt(frames, markHolder(target))
	})

	it('stops each mark under an AppearanceProvider with markMotion off', async () => {
		renderUI(
			<AppearanceProvider font={false} markMotion={false}>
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
})

/** The element that holds the mark of `label`: the nearest ancestor with a mark. */
function markHolder(label: Element): Element {
	const item = label.closest(':has(> [data-slot="mark"])')

	if (item === null) throw new Error(`No mark for ${label.textContent}`)

	return item
}
