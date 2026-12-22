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

const tree = (data: Record<string, JsonValue>, value: string) => (
	<JsonTree data={data} defaultExpandDepth={2} maxHeight="240px" search={{ value, filter: true }} />
)

describe('JsonTree: a branch that the filter empties', () => {
	it.each([
		{ name: 'the tree', data: SHORT },
		{ name: 'the window', data: makeLongJson(SHORT) },
	])('stays closed in $name, and opens again when the search clears', async ({ data }) => {
		const { rerender } = renderUI(tree(data, 'tag'))

		const tags = await screen.findByRole('treeitem', { name: /"tags"/ })

		expect(tags).toBeCollapsed()

		await userEvent.click(tags)

		expect(tags).toBeCollapsed()

		rerender(tree(data, ''))

		expect(await screen.findByText('"engineer"')).toBeInTheDocument()
	})
})
