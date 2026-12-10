import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { JsonValue } from '../../components/json-tree'
import { JsonTree } from '../../components/json-tree'
import { renderUI, screen } from '../helpers'
import { makeLongJson } from '../helpers/json-tree'

/**
 * A JsonTree under `maxHeight` swaps between the recursive tree and the window when `data` grows
 * past the threshold or shrinks under it. An uncontrolled toggle in one variant must outlive the
 * swap to the other. The file runs in the real browser, because jsdom renders no windowed row.
 */

const SHORT = { outer: { inner: 1 } }

const LONG = makeLongJson(SHORT)

const tree = (data: Record<string, JsonValue>) => <JsonTree data={data} maxHeight="240px" />

/** Opens the `outer` branch, and waits for its child. */
async function openOuter() {
	await userEvent.click(await screen.findByRole('treeitem', { name: /"outer"/, expanded: false }))

	await screen.findByText('"inner"')
}

describe('JsonTree: a swap between the tree and the window', () => {
	it.each([
		['the window to the tree', LONG, SHORT],
		['the tree to the window', SHORT, LONG],
	])('keeps a toggle from %s', async (_name, from, to) => {
		const { container, rerender } = renderUI(tree(from))

		// The recursive tree nests each open branch in a group, and the window has no group.
		const recursive = () => container.querySelector('[role="group"]') !== null

		expect(recursive()).toBe(from === SHORT)

		await openOuter()

		rerender(tree(to))

		expect(recursive()).toBe(to === SHORT)

		expect(await screen.findByText('"inner"')).toBeInTheDocument()
	})
})
