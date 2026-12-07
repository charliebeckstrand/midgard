import { useState } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Tree, TreeItem } from '../../../components/tree'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/**
 * A tree of two open branches between two leaves. A press of a row makes it
 * current, so the mark travels to it. A press of a branch also closes it, so
 * each case presses a leaf.
 */
function Files({ start }: { start: string }) {
	const [current, setCurrent] = useState(start)

	const item = (label: string, children?: React.ReactNode) => (
		<TreeItem
			label={label}
			defaultOpen
			current={current === label}
			onAction={() => setCurrent(label)}
		>
			{children}
		</TreeItem>
	)

	return (
		<Tree aria-label="Files">
			{item('LICENSE')}
			{item('src', [item('index.ts'), item('tree.ts')])}
			{item('docs', [item('guide.md')])}
			{item('README.md')}
		</Tree>
	)
}

/** One frame of the travel: whether the mark travels, whether it covers the probe of the case, and the element on top at the probe. */
type Sample = { traveling: boolean; covers: boolean; top: Element | null }

const row = (name: string) => screen.getByRole('treeitem', { name })

/**
 * The mark of the current row travels from the row that it leaves. While it
 * travels, the item of the row that it reaches goes under the other items. The
 * item is the box that holds the row and the group of the row, so the row
 * keeps its hover and its press. When the row went under and its item did
 * not, the box of the item painted over the row and took them.
 */
describe('Tree: the stacking of the mark that travels', () => {
	beforeAll(() => page.viewport(1024, 640))

	it.each([
		{ path: 'down to a top row', start: 'LICENSE', reach: 'README.md' },
		{ path: 'up to a top row', start: 'README.md', reach: 'LICENSE' },
		{ path: 'into a nested row', start: 'README.md', reach: 'tree.ts' },
		{ path: 'out of a nested row', start: 'guide.md', reach: 'LICENSE' },
	])('keeps the hit test of the row that it reaches ($path)', async ({ start, reach }) => {
		const { container } = renderUI(<Files start={start} />)

		await nextPaint()

		const reached = row(reach)

		const { left, top, width, height } = reached.getBoundingClientRect()

		const hits = await sampleMotionFrames(
			(): Element[] => {
				const mark = container.querySelector<HTMLElement>('[data-slot="mark"]')

				return mark?.dataset.traveling === undefined
					? []
					: [document.elementFromPoint(left + width / 2, top + height / 2) ?? document.body]
			},
			(read) => read.length > 0,
			{ during: async () => reached.click() },
		)

		expect(
			reached.contains(hits[0] ?? null),
			`the row that the mark reaches is on top: ${hits[0]?.outerHTML.slice(0, 300)}`,
		).toBe(true)
	})

	it.each([
		{ path: 'down', start: 'LICENSE', reach: 'README.md' },
		{ path: 'up', start: 'README.md', reach: 'LICENSE' },
		{ path: 'into a nested row', start: 'src', reach: 'tree.ts' },
		{ path: 'out of a nested row', start: 'index.ts', reach: 'README.md' },
		{ path: 'between nested rows', start: 'guide.md', reach: 'index.ts' },
	])(
		'paints the label of the row that it leaves over the mark ($path)',
		async ({ start, reach }) => {
			const { container } = renderUI(<Files start={start} />)

			await nextPaint()

			const left = row(start)

			const label = left.querySelector<HTMLElement>('[data-slot="tree-item-body"]')

			if (!label) throw new Error('no body on the row that the mark leaves')

			const box = label.getBoundingClientRect()

			const x = box.left + box.width / 2

			const y = box.top + box.height / 2

			const sample = await sampleMotionFrames(
				(): Sample => {
					const mark = container.querySelector<HTMLElement>('[data-slot="mark"]')

					if (!mark) return { traveling: false, covers: false, top: null }

					// The mark does not take a press, so the hit test skips it. Let it take
					// one, so that the hit test reads the paint order at the label.
					mark.style.pointerEvents = 'auto'

					const r = mark.getBoundingClientRect()

					return {
						traveling: mark.dataset.traveling !== undefined,
						covers: x > r.left && x < r.right && y > r.top && y < r.bottom,
						top: document.elementFromPoint(x, y),
					}
				},
				({ traveling, covers }) => traveling && covers,
				{ during: async () => row(reach).click() },
			)

			expect(
				sample.top && left.contains(sample.top),
				`the row that the mark leaves is on top: ${sample.top?.outerHTML.slice(0, 200)}`,
			).toBe(true)
		},
	)
})
