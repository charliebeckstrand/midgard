import type { ReactElement } from 'react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { JsonTree } from '../../components/json-tree'
import { flatTreeMoveTarget } from '../../components/json-tree/json-tree-keyboard'
import { JsonTreeNodeRow } from '../../components/json-tree/json-tree-node-row'
import type { FlatNode } from '../../components/json-tree/json-tree-utilities'
import { flattenTree, hasMoreNodes } from '../../components/json-tree/json-tree-utilities'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { ariaTarget, bySlot, fireEvent, getSlot, present, renderUI, screen } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'
import { makeLongJson } from '../helpers/json-tree'
import { stubMatchMedia } from '../helpers/stub-match-media'

describe('JsonTree', () => {
	it('renders with data-slot="json-tree" and role="tree"', () => {
		const { container } = renderUI(<JsonTree data={{}} />)

		const el = bySlot(container, 'json-tree')

		expect(el).toBeInTheDocument()

		expect(el).toHaveRole('tree')
	})

	it('renders primitive leaves with their values', () => {
		renderUI(
			<JsonTree data={{ name: 'Ada', age: 42, active: true, meta: null }} defaultExpandDepth={1} />,
		)

		expect(screen.getByText('"Ada"')).toBeInTheDocument()

		expect(screen.getByText('42')).toBeInTheDocument()

		expect(screen.getByText('true')).toBeInTheDocument()

		expect(screen.getByText('null')).toBeInTheDocument()
	})

	it('renders object keys with quotes and array indices without quotes', () => {
		renderUI(<JsonTree data={{ tags: ['a', 'b'] }} defaultExpandDepth={2} />)

		expect(screen.getByText('"tags"')).toBeInTheDocument()

		expect(screen.getByText('0')).toBeInTheDocument()

		expect(screen.getByText('1')).toBeInTheDocument()
	})

	it('escapes quotes and control characters in keys and string values', () => {
		const { container } = renderUI(
			<JsonTree data={{ 'say "hi"': 'line one\nline "two"' }} defaultExpandDepth={1} />,
		)

		const leaf = container.querySelector('[role="treeitem"][aria-level="2"]')

		expect(leaf).toHaveTextContent('"say \\"hi\\"":"line one\\nline \\"two\\""', {
			normalizeWhitespace: false,
		})
	})

	it('toggles a branch open and closed on click', () => {
		renderUI(<JsonTree data={{ nested: { value: 1 } }} defaultExpandDepth={1} />)

		expect(screen.queryByText('"value"')).not.toBeInTheDocument()

		const toggle = screen.getByText('"nested"').closest('button')

		if (!toggle) throw new Error('toggle not found')

		fireEvent.click(toggle)

		expect(screen.getByText('"value"')).toBeInTheDocument()
	})

	it('stamps data-open on each open group, and renders no group for a closed branch', () => {
		const { container } = renderUI(
			<JsonTree data={{ nested: { value: 1 } }} defaultExpandDepth={1} />,
		)

		const groups = () => [...container.querySelectorAll('[data-slot="json-group"]')]

		const before = groups()

		for (const group of before) expect(group).toHaveAttribute('data-open')

		const toggle = present(screen.getByText('"nested"').closest('button'), 'toggle')

		fireEvent.click(toggle)

		const after = groups()

		expect(after).toHaveLength(before.length + 1)

		for (const group of after) expect(group).toHaveAttribute('data-open')
	})

	it('restores a descendant expansion after its ancestor is collapsed and reopened', () => {
		renderUI(<JsonTree data={{ outer: { inner: { leaf: 1 } } }} defaultExpandDepth={2} />)

		const inner = screen.getByText('"inner"').closest('button')

		if (!inner) throw new Error('inner toggle not found')

		fireEvent.click(inner)

		expect(screen.getByText('"leaf"')).toBeInTheDocument()

		const outer = screen.getByText('"outer"').closest('button')

		if (!outer) throw new Error('outer toggle not found')

		// Collapsing unmounts every descendant, so a node holding its expansion
		// only in local state loses it. The tree-level memory outlives the unmount.
		fireEvent.click(outer)

		fireEvent.click(outer)

		expect(screen.getByText('"leaf"')).toBeInTheDocument()
	})

	it('shows a summary when a branch is closed', () => {
		renderUI(<JsonTree data={{ items: [1, 2, 3] }} defaultExpandDepth={1} />)

		expect(screen.getByText('3 items')).toBeInTheDocument()
	})

	it('calls onExpandedChange when controlled and a branch is toggled', () => {
		const onExpandedChange = vi.fn()

		// The root path is '$'; include it so the nested branch header renders.
		const expanded = new Set<string>(['$'])

		renderUI(
			<JsonTree
				data={{ nested: { value: 1 } }}
				expanded={expanded}
				onExpandedChange={onExpandedChange}
			/>,
		)

		const toggle = screen.getByText('"nested"').closest('button')

		if (!toggle) throw new Error('toggle not found')

		fireEvent.click(toggle)

		expect(onExpandedChange).toHaveBeenCalledOnce()

		const next = onExpandedChange.mock.calls[0]?.[0] as Set<string>

		expect(next.has('$.nested')).toBe(true)
	})

	it('stays read-only when controlled without onExpandedChange', () => {
		const expanded = new Set<string>(['$'])

		renderUI(<JsonTree data={{ nested: { value: 1 } }} expanded={expanded} />)

		const toggle = screen.getByText('"nested"').closest('button')

		if (!toggle) throw new Error('toggle not found')

		// Click is a no-op (controlled input with no onChange).
		fireEvent.click(toggle)

		expect(screen.queryByText('"value"')).not.toBeInTheDocument()
	})

	it('stays controlled when expanded turns undefined, and reads it as an empty set (§7.3)', () => {
		const onExpandedChange = vi.fn()

		const data = { nested: { value: 1 } }

		const { rerender } = renderUI(
			<JsonTree
				data={data}
				rootKey="root"
				expanded={new Set(['root'])}
				onExpandedChange={onExpandedChange}
			/>,
		)

		rerender(<JsonTree data={data} rootKey="root" onExpandedChange={onExpandedChange} />)

		// The depth default would open the root. The empty set keeps it closed.
		expect(screen.queryByText('"nested"')).not.toBeInTheDocument()

		const toggle = screen.getByText('"root"').closest('button')

		if (!toggle) throw new Error('toggle not found')

		fireEvent.click(toggle)

		expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith(new Set(['root']))
	})

	it('seeds a search match into an empty set after expanded turns undefined', () => {
		const onExpandedChange = vi.fn()

		const data = { outer: { needle: 'match' } }

		const { rerender } = renderUI(
			<JsonTree data={data} expanded={new Set(['$'])} onExpandedChange={onExpandedChange} />,
		)

		rerender(<JsonTree data={data} search="needle" onExpandedChange={onExpandedChange} />)

		expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith(new Set(['$', '$.outer']))
	})

	it('reflects the controlled expanded set on render', () => {
		const expanded = new Set<string>(['$', '$.nested'])

		renderUI(
			<JsonTree data={{ nested: { value: 1 } }} expanded={expanded} onExpandedChange={() => {}} />,
		)

		expect(screen.getByText('"value"')).toBeInTheDocument()
	})

	it('auto-expands matching branches when search is active without filter', () => {
		renderUI(<JsonTree data={{ outer: { needle: 'match' } }} search="needle" />)

		// Without expansion the inner "needle" key wouldn't be in the DOM.
		expect(screen.getByText('"needle"')).toBeInTheDocument()
	})

	it('seeds the branches containing a match into a controlled set', () => {
		const onExpandedChange = vi.fn()

		renderUI(
			<JsonTree
				data={{ outer: { inner: { needle: 'match' } }, other: { value: 1 } }}
				search="needle"
				expanded={new Set()}
				onExpandedChange={onExpandedChange}
			/>,
		)

		expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith(
			new Set(['$', '$.outer', '$.outer.inner']),
		)
	})

	it('opens a match of a controlled tree once the owner takes the seed', () => {
		function Owner() {
			const [expanded, setExpanded] = useState(() => new Set<string>())

			return (
				<JsonTree
					data={{ outer: { needle: 'match' } }}
					search="needle"
					expanded={expanded}
					onExpandedChange={setExpanded}
				/>
			)
		}

		renderUI(<Owner />)

		expect(screen.getByText('"needle"')).toBeInTheDocument()
	})

	it('does not report a search seed that adds no branch to a controlled set', () => {
		const onExpandedChange = vi.fn()

		renderUI(
			<JsonTree
				data={{ outer: { needle: 'match' } }}
				search="needle"
				expanded={new Set(['$', '$.outer'])}
				onExpandedChange={onExpandedChange}
			/>,
		)

		expect(onExpandedChange).not.toHaveBeenCalled()
	})

	it('collapses branches without matches when filter + search produces no entries', () => {
		renderUI(
			<JsonTree data={{ outer: { value: 'noop' } }} search={{ value: 'zzz', filter: true }} />,
		)

		expect(screen.queryByText('"value"')).not.toBeInTheDocument()
	})

	// The filter keeps "tags" for its key and drops each of its entries, so the
	// branch is empty and forced closed. A press on it records nothing.
	it.each<[string, (toggle: HTMLElement) => void]>([
		['a click', (toggle) => fireEvent.click(toggle)],
		['ArrowRight', (toggle) => fireEvent.keyDown(toggle, { key: 'ArrowRight' })],
	])('records no toggle from %s on a branch that the filter forces closed', (_name, press) => {
		const data = { name: 'Ada', tags: ['engineer', 'mathematician'] }

		const { rerender } = renderUI(<JsonTree data={data} search={{ value: 'tags', filter: true }} />)

		const toggle = screen.getByText('"tags"').closest('button')

		if (!toggle) throw new Error('toggle not found')

		press(toggle)

		expect(toggle).toBeCollapsed()

		rerender(<JsonTree data={data} search={{ value: '', filter: true }} />)

		expect(screen.getByText('"tags"').closest('button')).toBeCollapsed()

		expect(screen.queryByText('"engineer"')).not.toBeInTheDocument()
	})

	it.each([
		['string', 'Ada', '"Ada"'],
		['number', 42, '42'],
		['boolean', true, 'true'],
		['null', null, 'null'],
	] as const)('renders a %s root as a single leaf row', (_type, data, text) => {
		renderUI(<JsonTree data={data} />)

		expect(screen.getByText(text)).toBeInTheDocument()
	})

	it('renders an array root with index keys when expanded', () => {
		renderUI(<JsonTree data={[10, 20]} defaultExpandDepth={1} />)

		// Array indices render without quotes.
		expect(screen.getByText('0')).toBeInTheDocument()

		expect(screen.getByText('10')).toBeInTheDocument()

		expect(screen.getByText('20')).toBeInTheDocument()
	})

	it('toggles an array open and closed via its branch header', () => {
		renderUI(<JsonTree data={{ items: [1, 2, 3] }} defaultExpandDepth={1} />)

		const toggle = screen.getByText('"items"').closest('button')

		if (!toggle) throw new Error('toggle not found')

		// Initially closed at depth 1.
		expect(screen.queryByText('1')).not.toBeInTheDocument()

		fireEvent.click(toggle)

		// Each numeric index 0/1/2 appears once expanded.
		expect(screen.getByText('0')).toBeInTheDocument()

		fireEvent.click(toggle)

		expect(screen.queryByText('0')).not.toBeInTheDocument()
	})

	it('highlights a matching key when a search term is active without filter', () => {
		const { container } = renderUI(
			<JsonTree data={{ needle: 'value' }} defaultExpandDepth={1} search="needle" />,
		)

		// The branch header carrying the matching key is flagged via data-highlighted.
		const highlighted = container.querySelector('[data-highlighted]')

		expect(highlighted).toBeInTheDocument()
	})

	it('hides non-branch leaves that do not match the filtered search term', () => {
		renderUI(
			<JsonTree
				data={{ name: 'Ada', age: 42 }}
				defaultExpandDepth={1}
				search={{ value: 'Ada', filter: true }}
			/>,
		)

		expect(screen.getByText('"Ada"')).toBeInTheDocument()

		expect(screen.queryByText('42')).not.toBeInTheDocument()
	})

	// A polled or streamed payload gives a new `data` value with each update. The
	// rows that the search keeps must stay the same nodes, so the focus and the
	// roving position stay. The search state of the new value must not come from
	// the index of the old value, even for one commit.
	it.each([
		['the filter', { value: 'ship', filter: true }],
		['a highlight', 'ship'],
	] as const)('keeps each row and the focus across a new data value under %s', (_name, search) => {
		const make = () => ({ group: { ship: 'yes', other: 'no' }, extra: { ship: 1 } })

		const { container, rerender } = renderUI(
			<JsonTree data={make()} search={search} defaultExpandDepth={1} />,
		)

		const rows = () => Array.from(container.querySelectorAll<HTMLElement>('[role="treeitem"]'))

		const before = rows()

		const group = present(
			before.find((row) => row.textContent?.includes('"group"')),
			'group row',
		)

		group.focus()

		rerender(<JsonTree data={make()} search={search} defaultExpandDepth={1} />)

		const after = rows()

		expect(after).toHaveLength(before.length)

		// The same nodes, not equal copies.
		for (const [index, row] of after.entries()) expect(row).toBe(before[index])

		expect(document.activeElement).toBe(group)
	})

	describe('window', () => {
		const long = makeLongJson({ outer: { inner: 1 } })

		it('windows a long tree in a scroll region', () => {
			const { container } = renderUI(<JsonTree data={long} maxHeight="300px" />)

			const tree = getSlot(container, 'json-tree')

			// The window holds the screen too.
			expect(tree.style.maxHeight).toBe('min(300px, 100dvh)')

			expect(tree).toHaveClass('overflow-auto')

			// The window has no nested group, and the recursive tree has one.
			expect(container.querySelector('[role="group"]')).not.toBeInTheDocument()

			// A print renders each row, so the region drops its cap and its scroll.
			expect(tree).toHaveClass('print:overflow-visible', 'print:max-h-none!')
		})

		it(`renders a tree of ${WINDOW_ABOVE} nodes whole in its scroll region`, () => {
			const data = Array.from({ length: WINDOW_ABOVE - 1 }, (_, index) => index)

			const { container } = renderUI(<JsonTree data={data} maxHeight="300px" />)

			const tree = bySlot(container, 'json-tree')

			expect(tree).toHaveStyle({ maxHeight: '300px' })

			expect(tree).not.toHaveClass('max-h-dvh')

			expect(screen.getAllByRole('treeitem')).toHaveLength(WINDOW_ABOVE)
		})

		it('renders a long tree whole without maxHeight', () => {
			const { container } = renderUI(<JsonTree data={long} />)

			expect(container.querySelector('[role="group"]')).toBeInTheDocument()

			expect(bySlot(container, 'json-tree')).not.toHaveClass('overflow-auto')
		})

		it('renders a long tree whole while it prints', () => {
			stubMatchMedia((query) => query === 'print')

			const { container } = renderUI(<JsonTree data={long} maxHeight="300px" />)

			expect(container.querySelector('[role="group"]')).toBeInTheDocument()
		})

		it('fills the height of its parent under maxHeight="fill"', () => {
			const { container } = renderUI(<JsonTree data={long} maxHeight="fill" />)

			const tree = getSlot(container, 'json-tree')

			expect(tree).toHaveClass('h-full', 'max-h-dvh', 'print:h-auto')

			expect(tree.style.maxHeight).toBe('')
		})

		it.each<[string, () => ReactElement]>([
			[
				'mounts windowed with an active search term',
				() => (
					<JsonTree
						data={makeLongJson({ outer: { needle: 'match' } })}
						maxHeight="200px"
						search={{ value: 'needle', filter: true }}
					/>
				),
			],
		])('%s', (_name, ui) => {
			const { container } = renderUI(ui())

			expect(bySlot(container, 'json-tree')).toBeInTheDocument()
		})

		it('renders the rows in view on the server', () => {
			const data = Array.from({ length: 200 }, (_, id) => ({ id }))

			const markup = serverMarkup(<JsonTree data={data} maxHeight="480px" />)

			const rows = markup.querySelectorAll('[role="treeitem"]').length

			// The window assumes a tall scroller until the scroller measures, so the server
			// paints the rows in view, and only the first rows.
			expect(rows).toBeGreaterThan(480 / 24)

			expect(rows).toBeLessThan(data.length)
		})

		// B06-C14: the seed adds nothing to a fully expanded set, so the tree
		// must not report a change.
		it('does not report a search seed that adds no branch', () => {
			const onExpandedChange = vi.fn()

			renderUI(
				<JsonTree
					data={makeLongJson({ outer: { needle: 'match' } })}
					maxHeight="200px"
					search={{ value: 'needle' }}
					expanded={new Set(['$', '$.outer'])}
					onExpandedChange={onExpandedChange}
				/>,
			)

			expect(onExpandedChange).not.toHaveBeenCalled()
		})

		it('seeds the matches of new data under the same term', () => {
			const onExpandedChange = vi.fn()

			const expanded = new Set<string>(['$', '$.outer'])

			const { rerender } = renderUI(
				<JsonTree
					data={makeLongJson({ outer: { needle: 'match' } })}
					maxHeight="200px"
					search={{ value: 'needle' }}
					expanded={expanded}
					onExpandedChange={onExpandedChange}
				/>,
			)

			expect(onExpandedChange).not.toHaveBeenCalled()

			rerender(
				<JsonTree
					data={makeLongJson({ other: { needle: 'match' } })}
					maxHeight="200px"
					search={{ value: 'needle' }}
					expanded={expanded}
					onExpandedChange={onExpandedChange}
				/>,
			)

			const seeded = onExpandedChange.mock.calls.at(-1)?.[0] as Set<string>

			expect(seeded).toBeDefined()

			expect(seeded.has('$.other')).toBe(true)
		})

		it('seeds again when the reader types the same term after a clear', () => {
			const onExpandedChange = vi.fn()

			const data = makeLongJson({ outer: { needle: 'match' } })

			const tree = (search: string) => (
				<JsonTree
					data={data}
					maxHeight="200px"
					search={search}
					expanded={new Set()}
					onExpandedChange={onExpandedChange}
				/>
			)

			const { rerender } = renderUI(tree('needle'))

			expect(onExpandedChange).toHaveBeenCalledOnce()

			rerender(tree(''))

			rerender(tree('needle'))

			expect(onExpandedChange).toHaveBeenCalledTimes(2)
		})

		it('does not report expansion from an uncontrolled tree', () => {
			const onExpandedChange = vi.fn()

			renderUI(
				<JsonTree
					data={makeLongJson({ outer: { needle: 'match' } })}
					maxHeight="200px"
					search={{ value: 'needle' }}
					onExpandedChange={onExpandedChange}
				/>,
			)

			expect(onExpandedChange).not.toHaveBeenCalled()
		})

		it('never renders more rows than the flattened node count', () => {
			const data = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`key_${i}`, i]))

			const { container } = renderUI(
				<JsonTree data={data} maxHeight="400px" defaultExpandDepth={1} />,
			)

			// jsdom reports zero viewport; react-virtual renders 0 items plus
			// any initial overscan. Row count is bounded by the node count.
			const rows = container.querySelectorAll('[data-slot="json-node"], [data-slot="json-close"]')

			expect(rows.length).toBeLessThanOrEqual(101) // 100 leaves + 1 close
		})
	})
})

type LeafNode = Extract<FlatNode, { type: 'leaf' }>

type BranchNode = Extract<FlatNode, { type: 'branch-open' }>

// A root leaf. A case changes only the fields that it tests.
function leafNode(overrides: Partial<LeafNode> = {}): LeafNode {
	return {
		type: 'leaf',
		path: 'root',
		keyName: undefined,
		value: 1,
		depth: 0,
		setSize: 1,
		posInSet: 1,
		highlighted: false,
		...overrides,
	}
}

// A closed, empty root branch. A case changes only the fields that it tests.
function branchNode(overrides: Partial<BranchNode> = {}): BranchNode {
	return {
		type: 'branch-open',
		path: 'root',
		keyName: undefined,
		value: {},
		depth: 0,
		setSize: 1,
		posInSet: 1,
		open: false,
		count: 0,
		emptied: false,
		highlighted: false,
		...overrides,
	}
}

describe('JsonTreeNodeRow', () => {
	it('renders a deeper leaf node with its key and value, out of the Tab order', () => {
		const { container } = renderUI(
			<JsonTreeNodeRow
				index={0}
				node={leafNode({ path: 'root.a', keyName: 'a', depth: 1 })}
				onToggle={() => {}}
			/>,
		)

		expect(bySlot(container, 'json-node')).toBeInTheDocument()

		expect(screen.getByText('"a"')).toBeInTheDocument()

		expect(screen.getByText('1')).toBeInTheDocument()

		expect(bySlot(container, 'json-node')).toHaveAttribute('tabindex', '-1')
	})

	it.each([
		['leaf', leafNode({ keyName: 'needle', highlighted: true }), '"needle":1'],
		['branch', branchNode({ keyName: 'needle', highlighted: true }), '"needle":{}'],
	])('wraps the content of a matching %s row in <mark>', (_name, node, text) => {
		renderUI(<JsonTreeNodeRow index={0} node={node} onToggle={() => {}} />)

		expect(screen.getByRole('treeitem').querySelector('mark')).toHaveTextContent(text)
	})

	it('marks the root leaf as focusable', () => {
		const { container } = renderUI(
			<JsonTreeNodeRow index={0} node={leafNode()} onToggle={() => {}} />,
		)

		const node = bySlot(container, 'json-node')

		expect(node).toHaveAttribute('tabindex', '0')
	})

	it.each([
		['an array', [1, 2], ']'],
		['an object', { x: 1 }, '}'],
	])('renders a branch-close row with the matching bracket for %s', (_name, value, bracket) => {
		const { container } = renderUI(
			<JsonTreeNodeRow
				index={0}
				node={{ type: 'branch-close', path: 'root.a', depth: 1, value }}
				onToggle={() => {}}
			/>,
		)

		expect(getSlot(container, 'json-close').textContent).toContain(bracket)
	})

	it('renders a closed branch-open row with summary and closing bracket when count > 0', () => {
		const { container } = renderUI(
			<JsonTreeNodeRow
				index={0}
				node={branchNode({ value: [1, 2, 3], count: 3 })}
				onToggle={() => {}}
			/>,
		)

		const toggle = bySlot(container, 'json-node-toggle')

		expect(toggle).toBeCollapsed()

		expect(screen.getByText('3 items')).toBeInTheDocument()

		expect(container.textContent).toContain(']')
	})

	it('renders a closed branch-open row without a summary when count = 0', () => {
		const { container } = renderUI(
			<JsonTreeNodeRow index={0} node={branchNode()} onToggle={() => {}} />,
		)

		expect(screen.queryByText(/item/)).not.toBeInTheDocument()

		expect(container.textContent).toContain('}')
	})

	it('pluralizes the summary for exactly one item', () => {
		renderUI(
			<JsonTreeNodeRow index={0} node={branchNode({ value: [1], count: 1 })} onToggle={() => {}} />,
		)

		expect(screen.getByText('1 item')).toBeInTheDocument()
	})

	it('calls onToggle with the node path when the toggle is clicked', () => {
		const onToggle = vi.fn()

		const { container } = renderUI(
			<JsonTreeNodeRow
				index={0}
				node={branchNode({ path: 'root.a', keyName: 'a', value: { x: 1 }, depth: 1, count: 1 })}
				onToggle={onToggle}
			/>,
		)

		const toggle = getSlot<HTMLButtonElement>(container, 'json-node-toggle')

		fireEvent.click(toggle)

		expect(onToggle).toHaveBeenCalledWith('root.a')
	})

	it('sets data-open when the branch is open and omits the summary', () => {
		const { container } = renderUI(
			<JsonTreeNodeRow
				index={0}
				node={branchNode({ value: { a: 1 }, open: true, count: 1 })}
				onToggle={() => {}}
			/>,
		)

		expect(bySlot(container, 'json-node-toggle')).toHaveAttribute('data-open')

		expect(screen.queryByText('1 item')).not.toBeInTheDocument()
	})
})

describe('JsonTreeNodeRow tab stop', () => {
	it('carries the Tab stop on a windowed non-root row when tabbable', () => {
		// With virtualization the depth-0 root can scroll out of the DOM; the
		// stop must be assignable to whichever rendered row comes first.
		const { container, rerender } = renderUI(
			<JsonTreeNodeRow
				index={0}
				node={leafNode({ path: 'r.a.b', keyName: 'b', depth: 2 })}
				onToggle={() => {}}
				tabbable
			/>,
		)

		expect(container.querySelector('[role="treeitem"]')).toHaveAttribute('tabindex', '0')

		rerender(
			<JsonTreeNodeRow
				index={0}
				node={leafNode({ path: 'r.a.b', keyName: 'b', depth: 2 })}
				onToggle={() => {}}
			/>,
		)

		expect(container.querySelector('[role="treeitem"]')).toHaveAttribute('tabindex', '-1')
	})
})

describe('JsonTree virtualized set position', () => {
	it('gives each flat row its sibling count and its position', () => {
		const nodes = flattenTree({
			data: { a: 1, b: { c: 2 } },
			rootKey: undefined,
			isOpen: () => true,
			search: '',
			filter: false,
			searchIndex: new WeakMap(),
		})

		const positions = nodes.flatMap((node) =>
			node.type === 'branch-close' ? [] : [[node.path, node.posInSet, node.setSize]],
		)

		expect(positions).toEqual([
			['$', 1, 1],
			['$.a', 1, 2],
			['$.b', 2, 2],
			['$.b.c', 1, 1],
		])
	})

	it('counts only the siblings that a filtered search keeps', () => {
		const nodes = flattenTree({
			data: { hit: 1, miss: 2, also_hit: 3 },
			rootKey: undefined,
			isOpen: () => true,
			search: 'hit',
			filter: true,
			searchIndex: new WeakMap(),
		})

		const positions = nodes.flatMap((node) =>
			node.type === 'leaf' ? [[node.path, node.posInSet, node.setSize]] : [],
		)

		expect(positions).toEqual([
			['$.hit', 1, 2],
			['$.also_hit', 2, 2],
		])
	})

	it.each([
		[
			'leaf',
			{
				type: 'leaf',
				path: '$.b',
				keyName: 'b',
				value: 1,
				depth: 1,
				highlighted: false,
				setSize: 3,
				posInSet: 2,
			},
		],
		[
			'branch',
			{
				type: 'branch-open',
				path: '$.b',
				keyName: 'b',
				value: { x: 1 },
				depth: 1,
				open: false,
				count: 1,
				emptied: false,
				highlighted: false,
				setSize: 3,
				posInSet: 2,
			},
		],
	] as const)('puts aria-setsize and aria-posinset on a %s row', (_name, node) => {
		const { container } = renderUI(<JsonTreeNodeRow index={0} node={node} onToggle={() => {}} />)

		const item = container.querySelector('[role="treeitem"]')

		expect(item).toHaveAttribute('aria-setsize', '3')

		expect(item).toHaveAttribute('aria-posinset', '2')
	})
})

describe('JsonTree tree semantics', () => {
	it('sets aria-level on leaf treeitems by depth', () => {
		const { container } = renderUI(
			<JsonTree data={{ outer: { inner: 1 } }} defaultExpandDepth={5} />,
		)

		const leaf = container.querySelector('[role="treeitem"][data-slot="json-node"]')

		// outer (level 1) > inner object (level 2) > leaf "inner: 1" (level 3)
		expect(leaf).toHaveAttribute('aria-level', '3')
	})

	it('groups nested treeitems under role="group"', () => {
		const { container } = renderUI(<JsonTree data={{ outer: 1 }} defaultExpandDepth={5} />)

		expect(container.querySelector('[data-slot="json-group"]')).toHaveRole('group')
	})

	// WCAG 1.3.1: a search match is in the markup, not only in a wash. The Grid
	// marks its matches the same way.
	it('marks each search match with <mark> and leaves the other rows plain', () => {
		renderUI(
			<JsonTree
				data={{ needle: { city: 'needle town' }, other: 'plain' }}
				defaultExpandDepth={5}
				search="needle"
			/>,
		)

		const marks = screen
			.getAllByRole('treeitem')
			.map((item) => item.querySelector('mark')?.textContent ?? null)

		expect(marks).toEqual([null, '"needle":{', '"city":"needle town"', null])
	})

	it('hides the closing-bracket row from assistive tech', () => {
		const { container } = renderUI(<JsonTree data={{ outer: 1 }} defaultExpandDepth={5} />)

		expect(bySlot(container, 'json-close')).toHaveAttribute('aria-hidden', 'true')
	})

	// ARIA 1.2 requires a name on a tree.
	describe.each([
		['recursive', { a: 1 }],
		['windowed', makeLongJson({ a: 1 })],
	])('names the %s tree', (_name, data) => {
		it('with "JSON" when it has no name and no root key', () => {
			renderUI(<JsonTree data={data} maxHeight="200px" />)

			expect(screen.getByRole('tree', { name: 'JSON' })).toBeInTheDocument()
		})

		it('with the root key when it has no name', () => {
			renderUI(<JsonTree data={data} rootKey="payload" maxHeight="200px" />)

			expect(screen.getByRole('tree', { name: 'payload' })).toBeInTheDocument()
		})

		it('with its aria-label', () => {
			renderUI(<JsonTree data={data} rootKey="payload" aria-label="Response" maxHeight="200px" />)

			expect(screen.getByRole('tree', { name: 'Response' })).toBeInTheDocument()
		})

		it('with its aria-labelledby, in place of the default name', () => {
			renderUI(
				<>
					<h2 id="json-tree-name">Request body</h2>
					<JsonTree data={data} aria-labelledby="json-tree-name" maxHeight="200px" />
				</>,
			)

			const tree = screen.getByRole('tree', { name: 'Request body' })

			expect(tree).not.toHaveAttribute('aria-label')
		})
	})
})

describe('JsonTree group ownership', () => {
	// The child group is a sibling of the branch row in the DOM. The open row
	// owns it, and the content of the row alone names the row.
	it('owns the group of an open branch, and keeps the group text out of the name', () => {
		renderUI(<JsonTree data={{ user: { name: 'Ada' } }} rootKey="payload" defaultExpandDepth={5} />)

		const [root] = screen.getAllByRole('treeitem')

		const row = present(root, 'root row')

		const group = ariaTarget(row, 'aria-owns')

		expect(group).toHaveRole('group')

		expect(group.parentElement).toBe(row.closest('[data-slot="json-node"]'))

		const label = ariaTarget(row, 'aria-labelledby')

		expect(row).toHaveAccessibleName(label.textContent ?? '')

		expect(row).toHaveAccessibleName(expect.stringContaining('payload'))

		expect(row).not.toHaveAccessibleName(expect.stringContaining('Ada'))
	})

	it('drops the ownership when the branch closes, so the reference never dangles', () => {
		const { container } = renderUI(
			<JsonTree data={{ user: { name: 'Ada' } }} defaultExpandDepth={5} />,
		)

		const toggle = getSlot(container, 'json-node-toggle')

		fireEvent.click(toggle)

		expect(toggle).toBeCollapsed()

		expect(toggle).not.toHaveAttribute('aria-owns')
	})

	it('gives each branch of two trees its own group id', () => {
		renderUI(
			<>
				<JsonTree data={{ a: { b: 1 } }} aria-label="First" defaultExpandDepth={5} />
				<JsonTree data={{ a: { b: 1 } }} aria-label="Second" defaultExpandDepth={5} />
			</>,
		)

		const ids = screen
			.getAllByRole('treeitem')
			.map((item) => item.getAttribute('aria-owns'))
			.filter(Boolean)

		expect(ids.length).toBeGreaterThan(1)

		expect(new Set(ids).size).toBe(ids.length)
	})
})

describe('JsonTree Tab stop', () => {
	it('moves the single Tab stop to the row that takes focus', () => {
		const { container } = renderUI(<JsonTree data={{ a: 1, b: 2 }} defaultExpandDepth={1} />)

		const [root, first, second] = Array.from(
			container.querySelectorAll<HTMLElement>('[role="treeitem"]'),
		)

		present(root, 'root row').focus()

		fireEvent.keyDown(present(root, 'root row'), { key: 'ArrowDown' })

		fireEvent.keyDown(present(first, 'first row'), { key: 'ArrowDown' })

		expect(document.activeElement).toBe(second)

		// Tab out and back re-enters on the row that the reader left.
		present(second, 'second row').blur()

		const stops = container.querySelectorAll('[role="treeitem"][tabindex="0"]')

		expect(stops).toHaveLength(1)

		expect(stops[0]).toBe(second)
	})
})

describe('JsonTree horizontal arrows', () => {
	function rows(container: HTMLElement) {
		return Array.from(container.querySelectorAll<HTMLElement>('[role="treeitem"]'))
	}

	function key(container: HTMLElement, name: string) {
		fireEvent.keyDown(present(document.activeElement, 'focused row'), { key: name })

		return rows(container)
	}

	// jsdom renders no windowed rows; the browser suite covers the windowed tree.
	it('opens, closes, and moves to the child or parent', () => {
		const { container } = renderUI(
			<JsonTree data={{ outer: { inner: 1 } }} defaultExpandDepth={1} />,
		)

		const [root, outer] = rows(container)

		present(root, 'root row').focus()

		// An open branch: ArrowRight moves to its first child.
		key(container, 'ArrowRight')

		expect(document.activeElement).toBe(outer)

		// A closed branch: ArrowRight opens it, and focus stays.
		key(container, 'ArrowRight')

		expect(document.activeElement).toBeExpanded()

		expect(document.activeElement).toHaveTextContent('outer')

		// Now open: ArrowRight moves to the leaf.
		key(container, 'ArrowRight')

		expect(document.activeElement).toHaveAttribute('aria-level', '3')

		// A leaf: ArrowLeft moves to its parent.
		key(container, 'ArrowLeft')

		expect(document.activeElement).toHaveAttribute('aria-level', '2')

		// An open branch: ArrowLeft closes it, and focus stays.
		key(container, 'ArrowLeft')

		expect(document.activeElement).toBeCollapsed()

		// A closed branch: ArrowLeft moves to its parent.
		key(container, 'ArrowLeft')

		expect(document.activeElement).toHaveAttribute('aria-level', '1')

		// The root has no parent: ArrowLeft closes it, then does nothing.
		key(container, 'ArrowLeft')

		key(container, 'ArrowLeft')

		expect(document.activeElement).toHaveAttribute('aria-level', '1')
	})

	it('swaps the arrows in a right-to-left layout', () => {
		const { container } = renderUI(
			<div dir="rtl" style={{ direction: 'rtl' }}>
				<JsonTree data={{ outer: { inner: 1 } }} defaultExpandDepth={1} />
			</div>,
		)

		const [root, outer] = rows(container)

		present(root, 'root row').focus()

		key(container, 'ArrowLeft')

		expect(document.activeElement).toBe(outer)

		key(container, 'ArrowRight')

		expect(document.activeElement).toBe(root)
	})
})

describe('JsonTree: a consumer onKeyDown', () => {
	// Roving is the keyboard model of the tree, so a consumer handler that cancels
	// the key does not switch it off (CONVENTIONS §3.9).
	it('roves and moves when the handler cancels the key', () => {
		const { container } = renderUI(
			<JsonTree
				data={{ outer: { inner: 1 }, last: 2 }}
				defaultExpandDepth={1}
				onKeyDown={(event) => event.preventDefault()}
			/>,
		)

		const key = (name: string) =>
			fireEvent.keyDown(present(document.activeElement, 'focused row'), { key: name })

		const [root, outer, last] = Array.from(
			container.querySelectorAll<HTMLElement>('[role="treeitem"]'),
		)

		present(root, 'root row').focus()

		// An open branch: ArrowRight moves to its first child.
		key('ArrowRight')

		expect(document.activeElement).toBe(outer)

		// A closed branch: ArrowRight opens it, and focus stays.
		key('ArrowRight')

		expect(outer).toBeExpanded()

		expect(document.activeElement).toBe(outer)

		// An open branch: ArrowLeft closes it, and focus stays.
		key('ArrowLeft')

		expect(outer).toBeCollapsed()

		expect(document.activeElement).toBe(outer)

		key('ArrowDown')

		expect(document.activeElement).toBe(last)
	})
})

describe('flatTreeMoveTarget', () => {
	const nodes = flattenTree({
		data: { a: { b: 1 }, c: [], d: { e: 1 } },
		rootKey: undefined,
		isOpen: (path) => path !== '$.d',
		search: '',
		filter: false,
		searchIndex: new WeakMap(),
	})

	const findNodeIndex = (type: string, path: string) =>
		nodes.findIndex((node) => node.type === type && node.path === path)

	it('reaches the first child of an open branch', () => {
		expect(flatTreeMoveTarget(nodes, findNodeIndex('branch-open', '$.a'), 'child')).toBe(
			findNodeIndex('leaf', '$.a.b'),
		)
	})

	it('reaches the parent of a leaf and of a closed branch', () => {
		expect(flatTreeMoveTarget(nodes, findNodeIndex('leaf', '$.a.b'), 'parent')).toBe(
			findNodeIndex('branch-open', '$.a'),
		)

		expect(flatTreeMoveTarget(nodes, findNodeIndex('branch-open', '$.d'), 'parent')).toBe(
			findNodeIndex('branch-open', '$'),
		)
	})

	it('has no target past the root or into an empty branch', () => {
		expect(flatTreeMoveTarget(nodes, findNodeIndex('branch-open', '$'), 'parent')).toBeNull()

		expect(flatTreeMoveTarget(nodes, findNodeIndex('branch-open', '$.c'), 'child')).toBeNull()
	})

	it('finds every row it names', () => {
		expect(
			['$', '$.a', '$.c', '$.d'].map((path) => findNodeIndex('branch-open', path)),
		).not.toContain(-1)

		expect(findNodeIndex('leaf', '$.a.b')).not.toBe(-1)
	})
})

// jsdom's zero-size viewport renders no windowed rows, so the browser suite
// covers the virtualized variant.
describe('JsonTree collapsible', () => {
	const data = { outer: { inner: 1 } }

	it('keeps each branch open without a toggle when false', () => {
		const { container } = renderUI(
			<JsonTree data={data} collapsible={false} defaultExpandDepth={0} />,
		)

		expect(screen.getByText('"inner"')).toBeInTheDocument()

		expect(container.querySelector('[data-slot="json-node-toggle"]')).toBeNull()

		expect(container.querySelector('[aria-expanded]')).toBeNull()
	})

	it('keeps the root open and toggles the children when "children"', () => {
		const { container } = renderUI(
			<JsonTree data={data} collapsible="children" defaultExpandDepth={0} />,
		)

		const toggles = container.querySelectorAll('[data-slot="json-node-toggle"]')

		expect(toggles).toHaveLength(1)

		expect(toggles[0]).toHaveTextContent('"outer"')

		expect(screen.queryByText('"inner"')).toBeNull()

		fireEvent.click(toggles[0] as HTMLElement)

		expect(screen.getByText('"inner"')).toBeInTheDocument()
	})

	it('toggles the root and keeps the children open when "root"', () => {
		const { container } = renderUI(
			<JsonTree data={data} collapsible="root" defaultExpandDepth={1} />,
		)

		const toggles = container.querySelectorAll('[data-slot="json-node-toggle"]')

		expect(toggles).toHaveLength(1)

		expect(toggles[0]).toHaveAttribute('aria-level', '1')

		expect(screen.getByText('"inner"')).toBeInTheDocument()

		fireEvent.click(toggles[0] as HTMLElement)

		expect(screen.queryByText('"outer"')).toBeNull()
	})

	it('keeps a fixed branch open over a controlled expanded set', () => {
		renderUI(
			<JsonTree data={data} collapsible={false} expanded={new Set()} onExpandedChange={() => {}} />,
		)

		expect(screen.getByText('"inner"')).toBeInTheDocument()
	})

	it('moves ArrowLeft from a fixed branch to its parent', () => {
		const { container } = renderUI(<JsonTree data={data} collapsible={false} />)

		const items = container.querySelectorAll<HTMLElement>('[role="treeitem"]')

		const child = items[1] as HTMLElement

		child.focus()

		fireEvent.keyDown(child, { key: 'ArrowLeft' })

		expect(items[0]).toHaveFocus()
	})

	it('moves ArrowRight from a fixed branch to its first child', () => {
		const { container } = renderUI(<JsonTree data={data} collapsible={false} />)

		const [root, outer, inner] = container.querySelectorAll<HTMLElement>('[role="treeitem"]')

		present(root, 'root row').focus()

		fireEvent.keyDown(present(root, 'root row'), { key: 'ArrowRight' })

		expect(outer).toHaveFocus()

		fireEvent.keyDown(present(outer, 'outer row'), { key: 'ArrowRight' })

		expect(inner).toHaveFocus()
	})

	it('moves ArrowRight from the fixed root Tab stop to its first child when "children"', () => {
		const { container } = renderUI(
			<JsonTree data={data} collapsible="children" defaultExpandDepth={1} />,
		)

		const [root, outer] = container.querySelectorAll<HTMLElement>('[role="treeitem"]')

		expect(root).toHaveAttribute('tabindex', '0')

		present(root, 'root row').focus()

		fireEvent.keyDown(present(root, 'root row'), { key: 'ArrowRight' })

		expect(outer).toHaveFocus()
	})

	it('swaps the arrows of a fixed branch in a right-to-left layout', () => {
		const { container } = renderUI(
			<div dir="rtl" style={{ direction: 'rtl' }}>
				<JsonTree data={data} collapsible={false} />
			</div>,
		)

		const [root, outer] = container.querySelectorAll<HTMLElement>('[role="treeitem"]')

		present(root, 'root row').focus()

		fireEvent.keyDown(present(root, 'root row'), { key: 'ArrowLeft' })

		expect(outer).toHaveFocus()

		fireEvent.keyDown(present(outer, 'outer row'), { key: 'ArrowRight' })

		expect(root).toHaveFocus()
	})
})

describe('JsonTreeNodeRow collapsible', () => {
	it('renders a fixed branch row without a toggle', () => {
		const { container } = renderUI(
			<JsonTreeNodeRow
				index={0}
				collapsible="root"
				node={branchNode({
					path: '$.a',
					keyName: 'a',
					value: { b: 1 },
					depth: 1,
					open: true,
					count: 1,
				})}
				onToggle={() => {}}
			/>,
		)

		expect(container.querySelector('[data-slot="json-node-toggle"]')).toBeNull()

		expect(container.querySelector('[role="treeitem"]')).not.toHaveAttribute('aria-expanded')
	})
})

describe('JsonTree exiting group', () => {
	// A closed group stays in the DOM for its exit, and its real `m.div` is
	// `inert`. The mock `AnimatePresence` removes a group at once, so this test
	// sets the mark by hand. The browser `motion` project covers the real exit.
	it('moves roving focus over the rows of an exiting group', () => {
		const { container } = renderUI(
			<JsonTree data={{ a: { x: 1, y: 2 }, b: 3 }} defaultExpandDepth={2} />,
		)

		const [, branch, , , last] = Array.from(
			container.querySelectorAll<HTMLElement>('[role="treeitem"]'),
		).map((row, index) => present(row, `row ${index}`))

		if (!branch || !last) throw new Error('expected five rows')

		const group = ariaTarget(branch, 'aria-owns')

		group.setAttribute('inert', '')

		branch.focus()

		fireEvent.keyDown(branch, { key: 'ArrowDown' })

		expect(document.activeElement).toBe(last)

		fireEvent.keyDown(present(document.activeElement, 'focused row'), { key: 'ArrowUp' })

		expect(document.activeElement).toBe(branch)
	})
})

describe('JsonTree chevron', () => {
	it('turns the chevron on the element that carries the transform transition', () => {
		renderUI(<JsonTree data={{ nested: { value: 1 } }} defaultExpandDepth={1} />)

		const turned = document.querySelector('.lucide-chevron-right')?.parentElement

		expect(turned).toHaveAttribute('data-open')

		expect(turned).toHaveClass('data-open:rotate-90', 'motion-safe:transition-transform')
	})
})

describe('hasMoreNodes', () => {
	it.each<[string, Parameters<typeof hasMoreNodes>[0], boolean]>([
		['a leaf', 1, false],
		['a branch of limit - 1 entries', [1, 2], false],
		['a branch of limit entries', [1, 2, 3], true],
		['nodes in a closed branch', { a: { b: [1, 2] } }, true],
	])('counts %s against a limit of 3', (_name, data, expected) => {
		expect(hasMoreNodes(data, 3)).toBe(expected)
	})
})
