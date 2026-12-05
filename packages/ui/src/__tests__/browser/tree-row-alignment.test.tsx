import { File, Folder } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { StatusDot } from '../../components/status'
import { Tree, TreeItem } from '../../components/tree'
import { DensityProvider, densityLevels } from '../../providers/density'
import { present, renderUI, screen } from '../helpers'

const levels = densityLevels.map(({ value }) => value)

/**
 * The labels of a Tree line up at each density step. Each row starts with the
 * chevron column, then the row gap, then the label. A nested group adds one
 * level of `narabi.nest`, the column plus the gap, so a child label starts one
 * level after the label of its parent. The file runs in the real browser,
 * because jsdom has no layout.
 */
describe('Tree row alignment (real browser)', () => {
	/** The left edge of the text of a label. */
	const labelStart = (name: string) =>
		present(screen.getByText(name), name).getBoundingClientRect().left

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

		const row = present(screen.getByText('src').closest('[role="treeitem"]'), 'src row')

		const padding = Number.parseFloat(getComputedStyle(row).paddingInlineStart)

		// One level equals the distance from the content edge of a top-level row
		// to its label: the chevron column and the row gap.
		expect(child - parent).toBe(parent - (row.getBoundingClientRect().left + padding))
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
})
