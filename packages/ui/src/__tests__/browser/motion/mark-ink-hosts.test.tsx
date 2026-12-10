import type { ReactElement } from 'react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Calendar } from '../../../components/calendar'
import { Pagination, PaginationList, PaginationPage } from '../../../components/pagination'
import { Stepper, StepperIndicator, StepperStep, StepperTitle } from '../../../components/stepper'
import { Tree, TreeItem } from '../../../components/tree'
import { ChatList, ChatListItem } from '../../../modules/chat'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** The inks of the two copies of a label in one frame of a travel. */
type Sample = { rest: string; mark: string; restMarked: boolean; markMarked: boolean }

/** The label of the mark scope in `item`: the element with `data-mark-ink`. */
function labelIn(item: Element): HTMLElement {
	const label = item.matches('[data-mark-ink]')
		? item
		: item.querySelector<HTMLElement>('[data-mark-ink]')

	if (!(label instanceof HTMLElement) || label.dataset.markInk === '')
		throw new Error('no label of a mark scope')

	return label
}

/** Three pages. A press of a page makes it the current page. */
function Pages() {
	const [current, setCurrent] = useState('1')

	return (
		<Pagination>
			<PaginationList>
				{['1', '2', '3'].map((name) => (
					<PaginationPage key={name} current={current === name} onClick={() => setCurrent(name)}>
						{name}
					</PaginationPage>
				))}
			</PaginationList>
		</Pagination>
	)
}

/**
 * Three closed branches. A press of a row makes it the current row. Only a
 * closed branch rests in the muted ink, so the rows stay closed. Thus the ink
 * on the mark differs from the ink at rest.
 */
function Files() {
	const [current, setCurrent] = useState('a')

	return (
		<Tree aria-label="Files">
			{['a', 'b', 'c'].map((id) => (
				<TreeItem
					key={id}
					label={id}
					current={current === id}
					onAction={() => setCurrent(id)}
					open={false}
					onOpenChange={() => {}}
				>
					<TreeItem label={`${id}.txt`} />
				</TreeItem>
			))}
		</Tree>
	)
}

/** Three numbered steps. A press of a step makes it the current step. */
function Steps() {
	const [value, setValue] = useState(0)

	return (
		<Stepper value={value} onValueChange={setValue} orientation="horizontal">
			{['Account', 'Profile', 'Confirm'].map((title, index) => (
				<StepperStep key={title} value={index}>
					<StepperIndicator>{index + 1}</StepperIndicator>
					<StepperTitle>{title}</StepperTitle>
				</StepperStep>
			))}
		</Stepper>
	)
}

/**
 * Three conversations with a preview. A press of a row makes it the current
 * row. The preview is the label: on the mark it takes the muted rung of the
 * mark, and at rest the muted rung of the page.
 */
function Conversations() {
	const [current, setCurrent] = useState('Route plan')

	return (
		<ChatList aria-label="Conversations">
			{['Route plan', 'Depot handover', 'Fuel costs'].map((title) => (
				<ChatListItem
					key={title}
					title={title}
					preview={`Last message in ${title}`}
					current={current === title}
					onSelect={() => setCurrent(title)}
				/>
			))}
		</ChatList>
	)
}

/** A host of a `Mark` with a wash, and the item that a press makes current. */
type Host = { name: string; render: () => ReactElement; item: (root: HTMLElement) => HTMLElement }

const HOSTS: Host[] = [
	{
		name: 'Calendar day',
		render: () => <Calendar aria-label="Due date" defaultValue={new Date(2025, 5, 15)} />,
		item: (root) => {
			const day = root.querySelector<HTMLElement>('[data-date="2025-06-17"]')

			if (day === null) throw new Error('no cell for 17 June')

			return day
		},
	},
	{
		name: 'Pagination page',
		render: () => <Pages />,
		item: () => screen.getByRole('button', { name: '3' }),
	},
	{
		name: 'Tree row',
		render: () => <Files />,
		item: () => screen.getByRole('treeitem', { name: 'c' }),
	},
	{
		name: 'ChatList preview',
		render: () => <Conversations />,
		item: () => screen.getByRole('button', { name: /Fuel costs/ }),
	},
	{
		name: 'Stepper step',
		render: () => <Steps />,
		item: () => screen.getByRole('button', { name: /Confirm/ }),
	},
]

/**
 * Real-Motion check of the one rule of the ink of a label under a `Mark` with
 * a wash. While the mark travels, the label of the new item splits: the copy
 * inside the mark has `data-marked` and the ink of the label on the mark,
 * and the copy outside it has the ink of the label at rest. No host fades its
 * ink. `segment-ink-split.test.tsx` holds the frame of each clip.
 */
describe('the ink of a label under a Mark with a wash (real Motion)', () => {
	it.each(HOSTS)('splits the ink of the $name at the edge of the mark', async (host) => {
		const { container } = renderUI(host.render())

		const item = host.item(container)

		const label = labelIn(item)

		await nextPaint()

		const resting = getComputedStyle(label).color

		expect(getComputedStyle(label).transitionDuration).toBe('0s')

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const rest = label.nextElementSibling

				const mark = rest?.nextElementSibling

				if (rest?.getAttribute('data-slot') === 'mark-ink' && mark instanceof HTMLElement)
					samples.push({
						rest: getComputedStyle(rest).color,
						mark: getComputedStyle(mark).color,
						restMarked: rest.hasAttribute('data-marked'),
						markMarked: mark.hasAttribute('data-marked'),
					})

				return label.nextElementSibling?.getAttribute('data-slot') === 'mark-ink'
			},
			(split) => samples.length > 1 && !split,
			{ during: async () => item.click() },
		)

		const selected = getComputedStyle(label).color

		expect(selected).not.toBe(resting)

		expect(samples.length).toBeGreaterThan(1)

		for (const sample of samples)
			expect(sample).toEqual({
				rest: resting,
				mark: selected,
				restMarked: false,
				markMarked: true,
			})
	})
})
