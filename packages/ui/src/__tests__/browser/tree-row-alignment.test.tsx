import { File, Folder } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { StatusDot } from '../../components/status'
import { Tree, TreeItem } from '../../components/tree'
import { DensityProvider, densityLevels } from '../../providers/density'
import { present, renderUI, screen } from '../helpers'

const levels = densityLevels.map(({ value }) => value)

/**
 * The labels of a Tree line up at each density step. Each row starts with the
 * chevron column, then the row gap, then the label. The chevron column hangs
 * before the box of the row, so the box starts at the label. A nested group adds one
 * level of `narabi.nest`, the column plus the gap, so a child label starts one
 * level after the label of its parent. A tree with no branch and no prefix of
 * a leaf has no column. The file runs in the real browser,
 * because jsdom has no layout.
 */
describe('Tree row alignment (real browser)', () => {
	/** The left edge of the text of a label. */
	const labelStart = (name: string) =>
		present(screen.getByText(name), name).getBoundingClientRect().left

	/** The box of the chevron column of a row, which a leaf keeps empty. */
	const chevronBox = (name: string) =>
		present(
			screen
				.getByText(name)
				.closest('[role="treeitem"]')
				?.querySelector('[data-slot="tree-item-body"] > :first-child > :first-child'),
			`${name} chevron`,
		).getBoundingClientRect()

	it.each(levels)('puts a child label one level after its parent in a %s scope', (density) => {
		renderUI(
			<DensityProvider density={density}>
				<Tree aria-label="Files">
					<TreeItem label="src" defaultOpen>
						<TreeItem label="a.ts" />
					</TreeItem>
					<TreeItem label="README.md" />
				</Tree>
			</DensityProvider>,
		)

		const parent = labelStart('src')
		const child = labelStart('a.ts')

		expect(labelStart('README.md')).toBe(parent)

		// One level equals the distance from the chevron of a top-level row to its
		// label: the chevron column and the row gap.
		expect(child - parent).toBe(parent - chevronBox('src').left)
	})

	it.each(levels)('starts the box of each row at its label in a %s scope', (density) => {
		renderUI(
			<DensityProvider density={density}>
				<Tree aria-label="Files">
					<TreeItem label="src" defaultOpen>
						<TreeItem label="a.ts" current />
					</TreeItem>
				</Tree>
			</DensityProvider>,
		)

		// The chevron column hangs before the box of the row, on a branch and on a
		// leaf. Thus the fill of the current row starts at its label, and not at an
		// empty chevron column.
		for (const name of ['src', 'a.ts']) {
			const row = present(screen.getByText(name).closest('[role="treeitem"]'), `${name} row`)

			const box = row.getBoundingClientRect()

			const padding = Number.parseFloat(getComputedStyle(row).paddingInlineStart)

			expect(chevronBox(name).right).toBeLessThanOrEqual(box.left)

			expect(labelStart(name)).toBe(box.left + padding)

			// The space before the box is still the row: a press at the top of the
			// chevron column and a press in the gap after it land in the row.
			const chevron = chevronBox(name)

			for (const [x, y] of [
				[chevron.left + 1, box.top + 1],
				[box.left - 1, box.top + box.height / 2],
			] as const) {
				expect(document.elementFromPoint(x, y)?.closest('[role="treeitem"]')).toBe(row)
			}
		}
	})

	/** The box of the icon of a row. */
	const iconBox = (name: string) =>
		present(
			screen
				.getByText(name)
				.closest('[role="treeitem"]')
				?.querySelector('[data-slot="tree-item-body"] > svg'),
			`${name} icon`,
		).getBoundingClientRect()

	it.each(levels)('puts the prefix of a leaf in its chevron column in a %s scope', (density) => {
		renderUI(
			<DensityProvider density={density}>
				<Tree aria-label="Files">
					<TreeItem label="src" icon={<Folder />} defaultOpen>
						<TreeItem label="a.ts" icon={<File />} />
						<TreeItem label="b.ts" icon={<File />} prefix={<StatusDot status="info" />} />
					</TreeItem>
				</Tree>
			</DensityProvider>,
		)

		// The prefix does not move the icon of its row.
		expect(iconBox('b.ts').left).toBe(iconBox('a.ts').left)

		// The prefix fills the chevron column of the leaf, which is under the icon
		// of the parent.
		const prefix = present(
			screen
				.getByText('b.ts')
				.closest('[role="treeitem"]')
				?.querySelector('[data-slot="tree-item-prefix"]'),
			'prefix',
		).getBoundingClientRect()

		const parent = iconBox('src')

		expect(prefix.left).toBe(parent.left)

		expect(prefix.width).toBe(parent.width)
	})

	it.each(levels)('keeps a wide prefix of a leaf in its row in a %s scope', (density) => {
		renderUI(
			<DensityProvider density={density}>
				<Tree aria-label="Files">
					<TreeItem label="src" defaultOpen>
						<TreeItem
							label="a.ts"
							current
							prefix={<span className="inline-block w-12">New</span>}
						/>
					</TreeItem>
				</Tree>
			</DensityProvider>,
		)

		// The prefix of a leaf takes its chevron column, so the leaf has no column
		// that hangs. The whole prefix is in the box, and in the fill of the mark.
		const row = present(screen.getByText('a.ts').closest('[role="treeitem"]'), 'a.ts row')

		expect(screen.getByText('New').getBoundingClientRect().left).toBeGreaterThanOrEqual(
			row.getBoundingClientRect().left,
		)
	})

	it.each(levels)(
		'starts each row at the edge of a tree with no branch in a %s scope',
		(density) => {
			renderUI(
				<DensityProvider density={density}>
					<Tree aria-label="Files">
						<TreeItem label="a.ts" icon={<File />} current />
						<TreeItem label="b.ts" icon={<File />} />
					</Tree>
				</DensityProvider>,
			)

			// No row uses the chevron column, so the tree has no column. The box of
			// each row, and the fill of the current row, start at the edge of the tree.
			const tree = screen.getByRole('tree').getBoundingClientRect()

			for (const name of ['a.ts', 'b.ts']) {
				const row = present(screen.getByText(name).closest('[role="treeitem"]'), `${name} row`)

				const box = row.getBoundingClientRect()

				const padding = Number.parseFloat(getComputedStyle(row).paddingInlineStart)

				expect(box.left).toBe(tree.left)

				expect(iconBox(name).left).toBe(box.left + padding)

				expect(chevronBox(name).width).toBe(0)
			}
		},
	)

	it.each(levels)(
		'keeps the column of a tree with no branch for the prefix of a leaf in a %s scope',
		(density) => {
			renderUI(
				<DensityProvider density={density}>
					<Tree aria-label="Files">
						<TreeItem label="a.ts" icon={<File />} />
						<TreeItem label="b.ts" icon={<File />} prefix={<StatusDot status="info" />} />
					</Tree>
				</DensityProvider>,
			)

			// A prefix of a leaf takes the chevron column, so the column stays, and
			// the prefix does not move the icon of its row.
			expect(iconBox('b.ts').left).toBe(iconBox('a.ts').left)

			const row = present(screen.getByText('a.ts').closest('[role="treeitem"]'), 'a.ts row')

			expect(chevronBox('a.ts').right).toBeLessThanOrEqual(row.getBoundingClientRect().left)
		},
	)
})
