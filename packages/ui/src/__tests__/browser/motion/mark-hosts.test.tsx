import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Calendar } from '../../../components/calendar'
import { ColumnPicker } from '../../../components/column-picker'
import { Tree, TreeItem } from '../../../components/tree'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame: the inline transform of the mark, and the z-index of the item that holds it. */
type Sample = { transform: string; zIndex: string }

/**
 * A frame of the mark of `root` in each frame, until it rests. `item` finds the
 * item of the host that holds the mark, which goes under the other items while
 * the mark travels. By default, it is the parent of the mark.
 */
async function sampleTravel(
	root: ParentNode,
	press: () => void,
	item: (mark: HTMLElement) => Element | null = (mark) => mark.parentElement,
): Promise<Sample[]> {
	// A reader presses a group that has painted.
	await nextPaint()

	const samples: Sample[] = []

	await sampleMotionFrames(
		() => {
			const mark = root.querySelector<HTMLElement>('[data-slot="mark"]')

			const holder = mark && item(mark)

			if (mark && holder)
				samples.push({
					transform: mark.style.transform,
					zIndex: getComputedStyle(holder).zIndex,
				})

			return samples
		},
		(read) => read.some(({ transform }) => transform !== '') && read.at(-1)?.transform === '',
		{ during: async () => press() },
	)

	return samples
}

/**
 * Asserts that the mark moved in more than one frame and rests in `item`. While
 * the mark moves, its item goes under the other items, so their labels paint
 * over the mark. At rest, the item is back in place.
 */
function expectTravelTo(samples: Sample[], item: Element) {
	const travel = samples.filter(({ transform }) => transform !== '')

	expect(travel.length).toBeGreaterThan(1)

	expect(travel.map(({ zIndex }) => zIndex)).toEqual(travel.map(() => '-1'))

	expect(samples.at(-1)?.zIndex).toBe('auto')

	expect(item.querySelector('[data-slot="mark"]')).not.toBeNull()
}

type Node = { id: string; label: string; children?: Node[] }

const COMPANIES: Node[] = [
	{ id: 'acme', label: 'Acme Foods', children: [{ id: 'east', label: 'East' }] },
	{ id: 'cedar', label: 'Cedar Supply', children: [{ id: 'west', label: 'West' }] },
]

/** A tree of three rows. A press of a row makes it the current row. */
function Files() {
	const [current, setCurrent] = useState('a')

	return (
		<Tree aria-label="Files">
			{['a', 'b', 'c'].map((id) => (
				<TreeItem key={id} label={id} current={current === id} onAction={() => setCurrent(id)} />
			))}
		</Tree>
	)
}

/**
 * Real-Motion checks of the hosts that take a `Mark` for their current item:
 * the selected day of a Calendar that selects one day, the viewed row of a
 * ColumnPicker column, and the current row of a Tree.
 */
describe('Mark hosts (real Motion)', () => {
	it('moves the mark of the selected day to the next selected day', async () => {
		const { container } = renderUI(
			<Calendar aria-label="Due date" defaultValue={new Date(2025, 5, 15)} />,
		)

		const next = container.querySelector<HTMLElement>('[data-date="2025-06-20"]')

		if (next === null) throw new Error('No cell for 20 June')

		const samples = await sampleTravel(container, () => next.click())

		expectTravelTo(samples, next)
	})

	it('moves the mark of the viewed row to the next viewed row of its column', async () => {
		const { container } = renderUI(
			<ColumnPicker<Node>
				aria-label="Account access"
				items={COMPANIES}
				levels={[{ label: 'Companies' }, { label: 'Divisions' }]}
				getKey={(node) => node.id}
				getLabel={(node) => node.label}
				getChildren={(node) => node.children}
				getState={() => 'unchecked'}
				onToggle={() => {}}
				onToggleMany={() => {}}
				defaultPath={['acme']}
			/>,
		)

		const next = screen.getByRole('button', { name: 'Cedar Supply' })

		const samples = await sampleTravel(container, () => next.click())

		const row = next.closest('[data-slot="column-picker-row"]')

		if (row === null) throw new Error('No row for Cedar Supply')

		expectTravelTo(samples, row)
	})

	it('moves the mark of the current row to the next current row of the tree', async () => {
		const { container } = renderUI(<Files />)

		const next = screen.getByRole('treeitem', { name: 'c' })

		// The item root holds the row and its group, so it goes under, and the row does not.
		const samples = await sampleTravel(
			container,
			() => next.click(),
			(mark) => mark.closest('[data-slot="tree-item"]'),
		)

		expectTravelTo(samples, next)
	})
})
