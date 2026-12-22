import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { JsonValue } from '../../components/json-tree'
import { JsonTree } from '../../components/json-tree'
import { renderUI, screen } from '../helpers'
import { makeLongJson } from '../helpers/json-tree'

/**
 * A filter can keep a branch for its key and drop each of its entries. The recursive tree and the
 * window close such a branch, and a press on it records nothing. The file runs in the real browser,
 * because jsdom renders no windowed row.
 */

const SHORT = { tags: ['engineer'], tagline: 'Hi' }

const tree = (data: Record<string, JsonValue>, value: string, depth: number) => (
	<JsonTree
		data={data}
		defaultExpandDepth={depth}
		maxHeight="240px"
		search={{ value, filter: true }}
	/>
)

describe('JsonTree: a branch that the filter empties', () => {
	it.each([
		{ name: 'the tree', data: SHORT },
		{ name: 'the window', data: makeLongJson(SHORT) },
	])('stays closed in $name, and a press on it records nothing', async ({ data }) => {
		const { rerender } = renderUI(tree(data, 'tag', 2))

		const findTags = () => screen.findByRole('treeitem', { name: /"tags"/ })

		expect(await findTags()).toBeCollapsed()

		await userEvent.click(await findTags())

		expect(await findTags()).toBeCollapsed()

		// The search clears, and the depth default decides again. A recorded press
		// would hold the branch open at a depth of 1.
		rerender(tree(data, '', 1))

		expect(await findTags()).toBeCollapsed()

		rerender(tree(data, '', 2))

		expect(await findTags()).toBeExpanded()
	})
})
