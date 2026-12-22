import { fireEvent } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Tree, TreeItem, TreeSkeleton } from '../../components/tree'
import { hannou, iro, narabi } from '../../recipes/kiso'
import { act, ariaTarget, bySlot, getSlot, present, renderUI, screen } from '../helpers'
import { axe } from '../helpers/axe'

/** Each tree item in the container, in document order. */
const treeItems = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>('[role="treeitem"]'))

/** The tree item at `index` in document order. */
const row = (container: HTMLElement, index = 0) => treeItems(container)[index] as HTMLElement

describe('Tree', () => {
	it('announces sibling position via aria-posinset/aria-setsize', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultOpen>
					<TreeItem label="a.ts" />
					<TreeItem label="b.ts" />
					<TreeItem label="c.ts" />
				</TreeItem>
				<TreeItem label="README" />
			</Tree>,
		)

		const items = treeItems(container)

		// Roots: 1 of 2 and 2 of 2; nested: 2 of 3 for b.ts.
		expect(items[0]).toHaveAttribute('aria-posinset', '1')

		expect(items[0]).toHaveAttribute('aria-setsize', '2')

		const b = items.find((el) => el.textContent?.includes('b.ts'))

		expect(b).toHaveAttribute('aria-posinset', '2')

		expect(b).toHaveAttribute('aria-setsize', '3')
	})

	// A Fragment adds no level: its items are rendered siblings of the items
	// around it, at the root and inside a branch.
	it('gives the tree node to a consumer ref', () => {
		const ref = createRef<HTMLDivElement>()

		renderUI(
			<Tree aria-label="Files" ref={ref}>
				<TreeItem label="README" />
			</Tree>,
		)

		expect(ref.current).toBe(screen.getByRole('tree'))
	})

	it('counts the items inside a Fragment as siblings', () => {
		const sources = (
			<>
				<TreeItem label="a.ts" />
				<TreeItem label="b.ts" />
			</>
		)

		const notices = (
			<>
				<TreeItem label="README" />
				<TreeItem label="LICENSE" />
			</>
		)

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultOpen>
					{sources}
					<TreeItem label="c.ts" />
				</TreeItem>
				{notices}
			</Tree>,
		)

		const byLabel = (label: string) => treeItems(container).find((el) => el.textContent === label)

		const expected: Array<[string, string, string]> = [
			['a.ts', '1', '3'],
			['b.ts', '2', '3'],
			['c.ts', '3', '3'],
			['README', '2', '3'],
			['LICENSE', '3', '3'],
		]

		for (const [label, posinset, setsize] of expected) {
			expect(byLabel(label)).toHaveAttribute('aria-posinset', posinset)

			expect(byLabel(label)).toHaveAttribute('aria-setsize', setsize)
		}
	})

	// A false child renders nothing, so it is not a sibling and does not count.
	it('skips a false child in the count', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				{false}
				<TreeItem label="a.ts" />
				<TreeItem label="b.ts" />
			</Tree>,
		)

		const items = treeItems(container)

		expect(items[0]).toHaveAttribute('aria-posinset', '1')

		expect(items[1]).toHaveAttribute('aria-setsize', '2')
	})

	it('drops a branch subtree while closed under the default mount policy', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultOpen>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		fireEvent.click(screen.getByText('src'))

		expect(container.textContent).not.toContain('a.ts')
	})

	it('keeps a nested expansion across a parent collapse under mount="lazy"', () => {
		renderUI(
			<Tree aria-label="Files" mount="lazy">
				<TreeItem label="src" defaultOpen>
					<TreeItem label="nested">
						<TreeItem label="deep.ts" />
					</TreeItem>
				</TreeItem>
			</Tree>,
		)

		fireEvent.click(screen.getByText('nested'))

		expect(screen.getByText('deep.ts')).toBeInTheDocument()

		// Under `active` this collapse unmounts `nested`, taking its uncontrolled
		// open state with it, and reopening `src` shows it closed again. Held, the
		// subtree stays mounted and keeps that state.
		fireEvent.click(screen.getByText('src'))

		fireEvent.click(screen.getByText('src'))

		expect(screen.getByText('deep.ts')).toBeInTheDocument()
	})

	// Outside `AnimatePresence`, the `m` element does not go `inert` as it exits.
	// The held group sets it while it closes, so Tab cannot move focus into it
	// before it lands hidden.
	it('makes a held group inert while it closes under mount="lazy", and not while it is open', () => {
		const { container } = renderUI(
			<Tree aria-label="Files" mount="lazy">
				<TreeItem label="src" defaultOpen>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		const group = getSlot(container, 'tree-group')

		expect(group).not.toHaveAttribute('inert')

		fireEvent.click(screen.getByText('src'))

		expect(group).toHaveAttribute('inert')

		// A reopen during the close clears it.
		fireEvent.click(screen.getByText('src'))

		expect(group).not.toHaveAttribute('inert')
	})

	it('keeps one Tab stop when a caller closes a held branch that holds it', async () => {
		const files = (open: boolean) => (
			<Tree aria-label="Files" mount="lazy">
				<TreeItem label="src" open={open}>
					<TreeItem label="a.ts" />
				</TreeItem>
				<TreeItem label="README" />
			</Tree>
		)

		const { container, rerender } = renderUI(files(true))

		// A held item stays in the DOM while it is closed.
		const item = (name: string) => screen.getByRole('treeitem', { name, hidden: true })

		const tabStops = () => treeItems(container).filter((row) => row.tabIndex === 0)

		act(() => item('a.ts').focus())

		item('a.ts').blur()

		rerender(files(false))

		// Let the roving MutationObserver run.
		await Promise.resolve()

		expect(tabStops()).toEqual([item('src')])

		rerender(files(true))

		await Promise.resolve()

		expect(tabStops()).toEqual([item('src')])
	})

	it('gives the Tab stop to the branch when a caller closes a branch of a still tree', async () => {
		// With `animate` off, the group leaves in the commit that closes it.
		const files = (open: boolean) => (
			<Tree aria-label="Files" animate={false}>
				<TreeItem label="README" />
				<TreeItem label="src" open={open}>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>
		)

		const { container, rerender } = renderUI(files(true))

		const tabStops = () => treeItems(container).filter((row) => row.tabIndex === 0)

		act(() => screen.getByRole('treeitem', { name: 'a.ts' }).focus())

		screen.getByRole('treeitem', { name: 'a.ts' }).blur()

		rerender(files(false))

		// Let the roving MutationObserver run.
		await Promise.resolve()

		expect(screen.queryByRole('treeitem', { name: 'a.ts' })).toBeNull()

		expect(tabStops()).toEqual([screen.getByRole('treeitem', { name: 'src' })])
	})

	it('keeps the open state of a nested branch when animate changes', () => {
		const files = (animate: boolean) => (
			<Tree aria-label="Files" animate={animate}>
				<TreeItem label="src" defaultOpen>
					<TreeItem label="lib">
						<TreeItem label="a.ts" />
					</TreeItem>
				</TreeItem>
			</Tree>
		)

		const { rerender } = renderUI(files(true))

		fireEvent.click(screen.getByText('lib'))

		expect(screen.getByRole('treeitem', { name: 'lib' })).toBeExpanded()

		rerender(files(false))

		expect(screen.getByRole('treeitem', { name: 'lib' })).toBeExpanded()
	})

	// A disabled row has no tabindex, so it takes no focus. A demoted row takes `-1`.
	it('keeps a disabled row out of the focus order when a caller closes a held branch', async () => {
		const files = (open: boolean) => (
			<Tree aria-label="Files" mount="lazy">
				<TreeItem label="src" open={open}>
					<TreeItem label="a.ts" disabled />
					<TreeItem label="b.ts" />
				</TreeItem>
			</Tree>
		)

		const { rerender } = renderUI(files(true))

		const item = (name: string) => screen.getByRole('treeitem', { name, hidden: true })

		act(() => item('b.ts').focus())

		item('b.ts').blur()

		rerender(files(false))

		await Promise.resolve()

		rerender(files(true))

		await Promise.resolve()

		expect(item('a.ts')).not.toHaveAttribute('tabindex')
	})

	it('renders with data-slot="tree", role="tree", and the required accessible name', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Item 1" />
			</Tree>,
		)

		const el = bySlot(container, 'tree')

		expect(el).toBeInTheDocument()

		expect(el).toHaveRole('tree')

		expect(screen.getByRole('tree')).toHaveAccessibleName('Files')
	})
})

describe('TreeItem', () => {
	it('turns the chevron on the element that carries the transform transition', () => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Parent" defaultOpen>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const row = screen.getByRole('treeitem', { name: 'Parent' })

		const turned = row.querySelector('[data-open] .lucide-chevron-right')?.parentElement

		expect(turned).toHaveAttribute('data-open')

		expect(turned).toHaveClass('data-open:rotate-90', 'motion-safe:transition-transform')
	})

	it('renders prefix and suffix slots', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem
					label="Item"
					prefix={<span data-testid="pre">P</span>}
					suffix={<span data-testid="suf">S</span>}
				/>
			</Tree>,
		)

		expect(bySlot(container, 'tree-item-prefix')).toBeInTheDocument()

		expect(bySlot(container, 'tree-item-suffix')).toBeInTheDocument()

		expect(screen.getByTestId('pre')).toBeInTheDocument()

		expect(screen.getByTestId('suf')).toBeInTheDocument()
	})

	// The affixes are decorative, so a click on their content is a click on the row.
	it('toggles when clicking inside the prefix slot', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Parent" prefix={<span>pre</span>}>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const row = bySlot(container, 'tree-item-content')

		expect(row).toBeCollapsed()

		fireEvent.click(screen.getByText('pre'))

		expect(row).toBeExpanded()
	})

	it('toggles when clicking the label', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Parent" prefix={<span>pre</span>}>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const row = bySlot(container, 'tree-item-content')

		fireEvent.click(screen.getByText('Parent'))

		expect(row).toBeExpanded()
	})

	// A Fragment adds no level, so its contents decide leaf or branch.
	it.each([
		['reads an empty Fragment as a leaf', [], null],
		['reads a Fragment with an item as a branch', ['a.ts'], 'false'],
	])('%s', (_name, files, expanded) => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Folder">
					{/* biome-ignore lint/complexity/noUselessFragments: the Fragment is the case under test. */}
					<>
						{files.map((file) => (
							<TreeItem key={file} label={file} />
						))}
					</>
				</TreeItem>
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		if (expanded == null) {
			expect(row).not.toHaveAttribute('aria-expanded')
		} else {
			expect(row).toHaveAttribute('aria-expanded', expanded)
		}

		expect(row.querySelector('svg') != null).toBe(expanded != null)
	})

	// Each row presses one key on a parent row that starts open or closed and
	// reads where aria-expanded lands.
	it.each([
		['opens a closed parent on ArrowRight', false, 'ArrowRight', 'true'],
		['closes an open parent on ArrowLeft', true, 'ArrowLeft', 'false'],
		['toggles a closed parent on Enter', false, 'Enter', 'true'],
		['toggles a closed parent on Space', false, ' ', 'true'],
		['keeps an open branch open on ArrowRight', true, 'ArrowRight', 'true'],
		['keeps a closed branch closed on ArrowLeft', false, 'ArrowLeft', 'false'],
	])('%s', (_name, defaultOpen, key, expanded) => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Parent" defaultOpen={defaultOpen}>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		expect(row).toHaveAttribute('aria-expanded', String(defaultOpen))

		fireEvent.keyDown(row, { key })

		expect(row).toHaveAttribute('aria-expanded', expanded)
	})

	// The other two arrow cases move focus, as in the APG tree model.
	it('runs the onKeyDown of the consumer, and roving still moves the focus', () => {
		const onKeyDown = vi.fn()

		renderUI(
			<Tree aria-label="Files" onKeyDown={onKeyDown}>
				<TreeItem label="a.ts" />
				<TreeItem label="b.ts" />
			</Tree>,
		)

		const first = screen.getByRole('treeitem', { name: 'a.ts' })

		act(() => first.focus())

		fireEvent.keyDown(first, { key: 'Delete' })

		fireEvent.keyDown(first, { key: 'ArrowDown' })

		expect(onKeyDown.mock.calls.map(([event]) => event.key)).toEqual(['Delete', 'ArrowDown'])

		expect(screen.getByRole('treeitem', { name: 'b.ts' })).toHaveFocus()
	})

	it('moves to the first child of an open branch, and to the parent', () => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultOpen>
					<TreeItem label="lib">
						<TreeItem label="a.ts" />
					</TreeItem>
				</TreeItem>
			</Tree>,
		)

		const row = (name: string) => screen.getByRole('treeitem', { name })

		const key = (name: string) =>
			fireEvent.keyDown(present(document.activeElement, 'focused row'), { key: name })

		act(() => row('src').focus())

		// An open branch: ArrowRight moves to its first child.
		key('ArrowRight')

		expect(row('lib')).toHaveFocus()

		// A closed branch: ArrowRight opens it, and focus stays.
		key('ArrowRight')

		expect(row('lib')).toBeExpanded()

		expect(row('lib')).toHaveFocus()

		key('ArrowRight')

		expect(row('a.ts')).toHaveFocus()

		// A leaf: ArrowLeft moves to its parent.
		key('ArrowLeft')

		expect(row('lib')).toHaveFocus()

		// An open branch: ArrowLeft closes it, and focus stays.
		key('ArrowLeft')

		expect(row('lib')).toBeCollapsed()

		expect(row('lib')).toHaveFocus()

		// A closed branch: ArrowLeft moves to its parent.
		key('ArrowLeft')

		expect(row('src')).toHaveFocus()

		// The root has no parent: ArrowLeft closes it, then does nothing.
		key('ArrowLeft')

		key('ArrowLeft')

		expect(row('src')).toBeCollapsed()

		expect(row('src')).toHaveFocus()
	})

	// A chord such as Alt+ArrowLeft (history back) is for the browser. Each row
	// tries one of the four tree cases: open, close, to the child, to the parent.
	it.each([
		['Alt+ArrowRight on a closed branch', 'lib', 'ArrowRight', { altKey: true }],
		['Ctrl+ArrowLeft on an open branch', 'src', 'ArrowLeft', { ctrlKey: true }],
		['Cmd+ArrowRight on an open branch', 'src', 'ArrowRight', { metaKey: true }],
		['Alt+ArrowLeft on a closed branch', 'lib', 'ArrowLeft', { altKey: true }],
	])('ignores %s and keeps its default', (_name, from, key, modifier) => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultOpen>
					<TreeItem label="lib">
						<TreeItem label="a.ts" />
					</TreeItem>
				</TreeItem>
			</Tree>,
		)

		const row = (name: string) => screen.getByRole('treeitem', { name })

		act(() => row(from).focus())

		const proceeded = fireEvent.keyDown(row(from), { key, ...modifier })

		expect(proceeded).toBe(true)

		expect(row(from)).toHaveFocus()

		expect(row('src')).toBeExpanded()

		expect(row('lib')).toBeCollapsed()
	})

	describe('type-ahead', () => {
		const row = (name: string) => screen.getByRole('treeitem', { name })

		const type = (...keys: string[]) => {
			for (const key of keys) {
				fireEvent.keyDown(present(document.activeElement, 'focused row'), { key })
			}
		}

		it('moves to the visible row whose label starts with the typed letters', () => {
			renderUI(
				<Tree aria-label="Files">
					<TreeItem label="alpha" />
					<TreeItem label="beta" />
					<TreeItem label="bravo" />
				</Tree>,
			)

			act(() => row('alpha').focus())

			type('b', 'r')

			expect(row('bravo')).toHaveFocus()
		})

		it('cycles through the rows that start with a repeated letter', () => {
			renderUI(
				<Tree aria-label="Files">
					<TreeItem label="alpha" />
					<TreeItem label="beta" />
					<TreeItem label="bravo" />
				</Tree>,
			)

			act(() => row('alpha').focus())

			type('b')

			expect(row('beta')).toHaveFocus()

			type('b')

			expect(row('bravo')).toHaveFocus()

			type('b')

			expect(row('beta')).toHaveFocus()
		})

		it('matches the label alone, not the affix text of the row', () => {
			renderUI(
				<Tree aria-label="Files">
					<TreeItem label="alpha" prefix="zip" suffix="zulu" />
					<TreeItem label="omega" />
				</Tree>,
			)

			act(() => row('omega').focus())

			type('z')

			expect(row('omega')).toHaveFocus()
		})

		it('skips a row inside a closed group', () => {
			renderUI(
				<Tree aria-label="Files" mount="always">
					<TreeItem label="alpha" />
					<TreeItem label="src">
						<TreeItem label="secret" />
					</TreeItem>
					<TreeItem label="settings" />
				</Tree>,
			)

			act(() => row('alpha').focus())

			type('s', 'e')

			expect(row('settings')).toHaveFocus()
		})
	})

	it('ignores key events that bubble from descendants', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Parent">
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		// Simulate a key event that originated from the inner span.
		const label = present(row.querySelector('span:last-of-type'), 'span:last-of-type')

		fireEvent.keyDown(label, { key: 'Enter' })

		expect(row).toBeCollapsed()
	})

	it('moves the roving tabIndex onto the focused tree-item', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="One" />
				<TreeItem label="Two" />
				<TreeItem label="Three" />
			</Tree>,
		)

		const rows = container.querySelectorAll<HTMLElement>('[data-slot="tree-item-content"]')

		const first = rows[0] as HTMLElement

		const second = rows[1] as HTMLElement

		// The mount-time effect makes the first item tabbable.
		expect(first.tabIndex).toBe(0)

		expect(second.tabIndex).toBe(-1)

		// Focusing the second item moves the tabIndex through the roving focusin listener.
		fireEvent.focus(second)

		expect(second.tabIndex).toBe(0)

		expect(first.tabIndex).toBe(-1)
	})

	it('ignores focus events that bubble from outside any tree-item', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="One" />
			</Tree>,
		)

		const root = getSlot(container, 'tree')

		const row = getSlot(container, 'tree-item-content')

		// Initial tabIndex from the mount-time roving effect.
		expect(row.tabIndex).toBe(0)

		// A focus event targeting the wrapper (no closest treeitem) must be a no-op.
		fireEvent.focus(root)

		expect(row.tabIndex).toBe(0)
	})

	it('pads each nested group by the indent step when the Tree opts in', () => {
		const { container } = renderUI(
			<Tree aria-label="Files" indent>
				<TreeItem label="Parent" defaultOpen>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const rows = container.querySelectorAll<HTMLElement>('[data-slot="tree-item-content"]')

		expect(rows.length).toBe(2)

		// The rows carry no inline indent: the nested group pads its start.
		for (const row of rows) expect(row.style.paddingLeft).toBe('')

		// One level of `narabi.nest`: the chevron column plus the row gap.
		expect(getSlot(container, 'tree-group').className).toContain(narabi.nest.indent)
	})

	it('pads no nested group when the Tree opts out of the indent', () => {
		const { container } = renderUI(
			<Tree aria-label="Files" indent={false}>
				<TreeItem label="Parent" defaultOpen>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		expect(getSlot(container, 'tree-group').className).not.toContain('density-ps-')
	})

	it('marks a current TreeItem with aria-current', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Selected" current />
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		expect(row).toBeInTheDocument()

		expect(row).toHaveAttribute('aria-current', 'true')

		expect(bySlot(row, 'mark')).toBeInTheDocument()
	})

	it('omits aria-current on a non-current TreeItem', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Plain" />
			</Tree>,
		)

		expect(bySlot(container, 'tree-item-content')).not.toHaveAttribute('aria-current')

		expect(bySlot(container, 'mark')).toBeNull()
	})

	it('passes a custom className through to the row content', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Styled" className="my-row" />
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		expect(row.className).toContain('my-row')
	})

	// Only a row that acts on a click takes the hover wash and shows the pointer. The
	// render decides it, so the first paint is final.
	it.each([
		[
			'a branch',
			<TreeItem key="r" label="Row">
				<TreeItem label="Child" />
			</TreeItem>,
		],
		['a checkable leaf', <TreeItem key="r" label="Row" defaultChecked={false} />],
		['a leaf with onAction', <TreeItem key="r" label="Row" onAction={() => {}} />],
	])('gives %s the hover and the pointer', (_, item) => {
		const { container } = renderUI(<Tree aria-label="Files">{item}</Tree>)

		expect(getSlot(container, 'tree-item-content')).toHaveClass(
			'cursor-pointer',
			'hover:not-disabled:not-data-disabled:text-zinc-950',
			...hannou.tint.hoverEnabled,
		)
	})

	it('leaves a row that does nothing on a click without the hover and the pointer', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Leaf" prefix={<span>•</span>} />
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		expect(row).not.toHaveClass('cursor-pointer')

		expect(row.className).not.toMatch(/(^|\s|:)hover:/)
	})

	// Only the row of a closed branch is muted. A leaf and an open branch have the
	// strong ink, and a branch takes the strong ink when it opens.
	it('mutes only the row of a closed branch', () => {
		renderUI(
			<Tree aria-label="Animals">
				<TreeItem label="Mammals" defaultOpen>
					<TreeItem label="Dog" />
				</TreeItem>
				<TreeItem label="Birds">
					<TreeItem label="Owl" />
				</TreeItem>
			</Tree>,
		)

		const row = (name: string) => screen.getByRole('treeitem', { name })

		expect(row('Birds')).toHaveClass(...iro.text.muted)

		// `not.toHaveClass` with two names passes when one of them is missing, so
		// each muted class is checked alone.
		const expectStrong = (name: string) => {
			expect(row(name)).toHaveClass(...iro.text.default)

			for (const muted of iro.text.muted) expect(row(name)).not.toHaveClass(muted)
		}

		expectStrong('Mammals')

		expectStrong('Dog')

		fireEvent.click(row('Birds'))

		expectStrong('Birds')
	})

	it('honors controlled open=true and ignores defaultOpen', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Parent" open defaultOpen={false}>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		expect(row).toBeExpanded()
	})

	it('fires onOpenChange when controlled, without changing the row state', () => {
		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="Parent" open={false} onOpenChange={onOpenChange}>
					<TreeItem label="Child" />
				</TreeItem>
			</Tree>,
		)

		const row = getSlot(container, 'tree-item-content')

		fireEvent.click(screen.getByText('Parent'))

		expect(onOpenChange).toHaveBeenCalledWith(true)

		// Controlled: open stays false until the parent flips the prop.
		expect(row).toBeCollapsed()
	})
})

describe('TreeItem group ownership', () => {
	// The child group is a sibling of the row in the DOM. The open row owns it,
	// and the label and the suffix name the row.
	it('owns the group of an open branch, and takes its name from the label and the suffix', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultOpen suffix={<span>3 files</span>}>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		const row = screen.getByRole('treeitem', { name: 'src 3 files' })

		const group = ariaTarget(row, 'aria-owns')

		expect(group).toHaveRole('group')

		expect(group).toBe(getSlot(container, 'tree-group'))

		expect(group).toContainElement(screen.getByRole('treeitem', { name: 'a.ts' }))
	})

	it.each([false, ''])('takes its name from the label alone for a suffix of %j', (suffix) => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" suffix={suffix} />
			</Tree>,
		)

		const row = screen.getByRole('treeitem', { name: 'src' })

		// The reference names only the label, so it never points at a missing suffix.
		expect(row.getAttribute('aria-labelledby')?.split(' ')).toHaveLength(1)
	})

	it('drops the ownership while the branch is closed, so the reference never dangles', () => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src">
					<TreeItem label="a.ts" />
				</TreeItem>
				<TreeItem label="README" />
			</Tree>,
		)

		const row = screen.getByRole('treeitem', { name: 'src' })

		expect(row).not.toHaveAttribute('aria-owns')

		fireEvent.click(row)

		expect(ariaTarget(row, 'aria-owns')).toHaveRole('group')

		expect(screen.getByRole('treeitem', { name: 'README' })).not.toHaveAttribute('aria-owns')
	})
})

describe('TreeItem onAction', () => {
	it.each(['Enter', ' '])('toggles a branch one time for a held %j', (key) => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src">
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		fireEvent.keyDown(row(container), { key })

		expect(fireEvent.keyDown(row(container), { key, repeat: true })).toBe(false)

		expect(row(container)).toBeExpanded()
	})

	it.each(['Enter', 'ArrowRight'])('leaves Alt+%s on a branch to the browser', (key) => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src">
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		expect(fireEvent.keyDown(row(container), { key, altKey: true })).toBe(true)

		expect(row(container)).toBeCollapsed()
	})

	it('reports a leaf activation by click and by Enter', () => {
		const onAction = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="a.ts" onAction={onAction} />
			</Tree>,
		)

		fireEvent.click(row(container))

		expect(onAction).toHaveBeenCalledOnce()

		fireEvent.keyDown(row(container), { key: 'Enter' })

		expect(onAction).toHaveBeenCalledTimes(2)

		fireEvent.keyDown(row(container), { key: ' ' })

		expect(onAction).toHaveBeenCalledTimes(3)
	})

	// A branch activation toggles, and onOpenChange reports that; the activation
	// itself is a separate fact, so both fire.
	it('reports a branch activation beside its toggle', () => {
		const onAction = vi.fn()

		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" onAction={onAction} onOpenChange={onOpenChange}>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		fireEvent.click(row(container))

		expect(onAction).toHaveBeenCalledOnce()

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)
	})

	// The box and Space toggle the check; the row was never activated.
	it('says nothing for a click on the check box or for Space on a checkable row', () => {
		const onAction = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="a.ts" defaultChecked={false} onAction={onAction} />
			</Tree>,
		)

		fireEvent.click(getSlot(container, 'tree-item-check'))

		fireEvent.keyDown(row(container), { key: ' ' })

		expect(onAction).not.toHaveBeenCalled()

		// The row itself still reports.
		fireEvent.click(row(container))

		expect(onAction).toHaveBeenCalledOnce()
	})

	// The arrows move the expansion, not the row.
	it('says nothing for ArrowRight or ArrowLeft', () => {
		const onAction = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" onAction={onAction}>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		fireEvent.keyDown(row(container), { key: 'ArrowRight' })

		fireEvent.keyDown(row(container), { key: 'ArrowLeft' })

		expect(onAction).not.toHaveBeenCalled()
	})
})

describe('TreeItem checked', () => {
	it('puts the state on the treeitem and draws a box hidden from AT', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" checked="mixed" onCheckedChange={() => {}} defaultOpen>
					<TreeItem label="a.ts" checked onCheckedChange={() => {}} />
					<TreeItem label="b.ts" checked={false} onCheckedChange={() => {}} />
				</TreeItem>
				<TreeItem label="README.md" />
			</Tree>,
		)

		expect(row(container, 0)).toHaveAttribute('aria-checked', 'mixed')

		expect(row(container, 3)).not.toHaveAttribute('aria-checked')

		const box = getSlot(row(container, 0), 'tree-item-check')

		expect(box).toHaveAttribute('aria-hidden', 'true')

		// No control sits inside a row, so the tree keeps one Tab stop.
		expect(container.querySelector('[role="treeitem"] :is(input, button, [tabindex])')).toBeNull()

		expect(row(container, 3).querySelector('[data-slot="tree-item-check"]')).toBeNull()
	})

	it('toggles an uncontrolled check by Space, by a box click, and by a leaf activation', () => {
		const onCheckedChange = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="a.ts" defaultChecked={false} onCheckedChange={onCheckedChange} />
			</Tree>,
		)

		fireEvent.keyDown(row(container), { key: ' ' })

		expect(row(container)).toBeChecked()

		fireEvent.click(getSlot(container, 'tree-item-check'))

		expect(row(container)).toBeUnchecked()

		fireEvent.click(screen.getByText('a.ts'))

		expect(row(container)).toBeChecked()

		fireEvent.keyDown(row(container), { key: 'Enter' })

		expect(row(container)).toBeUnchecked()

		expect(onCheckedChange.mock.calls).toEqual([[true], [false], [true], [false]])
	})

	it('reports a mixed row as checked on toggle, without changing a controlled row', () => {
		const onCheckedChange = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" checked="mixed" onCheckedChange={onCheckedChange}>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		fireEvent.keyDown(row(container), { key: ' ' })

		expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith(true)

		expect(row(container)).toHaveAttribute('aria-checked', 'mixed')
	})

	// A branch row keeps Enter and a label click for its expansion.
	it('toggles a checkable branch open on Enter and checks it on Space', () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultChecked={false}>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		fireEvent.keyDown(row(container), { key: 'Enter' })

		expect(row(container)).toBeExpanded()

		expect(row(container)).toBeUnchecked()

		fireEvent.keyDown(row(container), { key: ' ' })

		expect(row(container)).toBeExpanded()

		expect(row(container)).toBeChecked()
	})

	it('has no axe violations', async () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultChecked="mixed" defaultOpen>
					<TreeItem label="a.ts" defaultChecked />
					<TreeItem label="b.ts" defaultChecked={false} />
				</TreeItem>
			</Tree>,
		)

		expect((await axe(container)).violations).toEqual([])
	})
})

describe('TreeItem disabled', () => {
	const row = (name: string) => screen.getByRole('treeitem', { name })

	const key = (name: string) =>
		fireEvent.keyDown(present(document.activeElement, 'focused row'), { key: name })

	it('marks the row and takes it out of focus', () => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="a.ts" disabled />
			</Tree>,
		)

		expect(row('a.ts')).toHaveAttribute('aria-disabled', 'true')

		expect(row('a.ts')).toHaveAttribute('data-disabled', '')

		expect(row('a.ts')).not.toHaveAttribute('tabindex')
	})

	it('does not toggle, check, or report a click', () => {
		const onAction = vi.fn()

		const onOpenChange = vi.fn()

		const onCheckedChange = vi.fn()

		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem
					label="src"
					disabled
					defaultChecked={false}
					onAction={onAction}
					onOpenChange={onOpenChange}
					onCheckedChange={onCheckedChange}
				>
					<TreeItem label="a.ts" />
				</TreeItem>
			</Tree>,
		)

		fireEvent.click(row('src'))

		fireEvent.click(getSlot(container, 'tree-item-check'))

		expect(row('src')).toBeCollapsed()

		expect(onAction).not.toHaveBeenCalled()

		expect(onOpenChange).not.toHaveBeenCalled()

		expect(onCheckedChange).not.toHaveBeenCalled()
	})

	it('is skipped by the arrows, type-ahead, and the Tab stop', () => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="alpha" disabled />
				<TreeItem label="beta" />
				<TreeItem label="bravo" disabled />
				<TreeItem label="gamma" />
			</Tree>,
		)

		expect(row('beta').tabIndex).toBe(0)

		act(() => row('beta').focus())

		key('ArrowDown')

		expect(row('gamma')).toHaveFocus()

		key('Home')

		expect(row('beta')).toHaveFocus()

		key('b')

		expect(row('beta')).toHaveFocus()
	})

	it('moves ArrowRight to the first enabled child', () => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" defaultOpen>
					<TreeItem label="a.ts" disabled />
					<TreeItem label="b.ts" />
				</TreeItem>
			</Tree>,
		)

		act(() => row('src').focus())

		key('ArrowRight')

		expect(row('b.ts')).toHaveFocus()
	})

	// ARIA applies `aria-disabled` to the owned group, so each item in it is disabled.
	it('disables each item in the group of a disabled branch', () => {
		renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" disabled defaultOpen>
					<TreeItem label="lib" defaultOpen>
						<TreeItem label="a.ts" />
					</TreeItem>
				</TreeItem>
				<TreeItem label="README" />
			</Tree>,
		)

		for (const name of ['src', 'lib', 'a.ts']) {
			expect(row(name)).toHaveAttribute('aria-disabled', 'true')
		}

		expect(row('README')).not.toHaveAttribute('aria-disabled')

		expect(row('README').tabIndex).toBe(0)
	})

	it('moves the Tab stop off a row that turns disabled', async () => {
		const files = (disabled: boolean) => (
			<Tree aria-label="Files">
				<TreeItem label="a.ts" disabled={disabled} />
				<TreeItem label="b.ts" />
			</Tree>
		)

		const { container, rerender } = renderUI(files(false))

		expect(row('a.ts').tabIndex).toBe(0)

		rerender(files(true))

		// Let the roving MutationObserver run.
		await Promise.resolve()

		expect(treeItems(container).filter((item) => item.tabIndex === 0)).toEqual([row('b.ts')])
	})

	// The focus can stay on a row that turns disabled, for example when its own
	// action disables it. A key on it then toggles nothing.
	it('ignores Enter and Space on a focused row that turns disabled', () => {
		const onAction = vi.fn()

		const onCheckedChange = vi.fn()

		const files = (disabled: boolean) => (
			<Tree aria-label="Files">
				<TreeItem
					label="a.ts"
					disabled={disabled}
					checked={false}
					onCheckedChange={onCheckedChange}
					onAction={onAction}
				/>
			</Tree>
		)

		const { rerender } = renderUI(files(false))

		act(() => row('a.ts').focus())

		rerender(files(true))

		fireEvent.keyDown(row('a.ts'), { key: 'Enter' })

		fireEvent.keyDown(row('a.ts'), { key: ' ' })

		expect(onAction).not.toHaveBeenCalled()

		expect(onCheckedChange).not.toHaveBeenCalled()
	})

	it('has no axe violations', async () => {
		const { container } = renderUI(
			<Tree aria-label="Files">
				<TreeItem label="src" disabled defaultOpen>
					<TreeItem label="a.ts" />
				</TreeItem>
				<TreeItem label="README" />
			</Tree>,
		)

		expect((await axe(container)).violations).toEqual([])
	})
})

describe('TreeSkeleton', () => {
	// Each row holds its depth spacers, the chevron column, and two placeholders.
	const spacers = (row: Element) => row.querySelectorAll(':scope > span').length - 1

	it('hides its rows from assistive technology and nests them in a fixed pattern', () => {
		const { container } = renderUI(<TreeSkeleton rows={5} />)

		const root = present(container.firstElementChild, 'skeleton')

		expect(root).toHaveAttribute('aria-hidden', 'true')

		expect(Array.from(root.children, spacers)).toStrictEqual([0, 1, 2, 1, 0])
	})

	it('draws no indent when the tree does not indent', () => {
		const { container } = renderUI(<TreeSkeleton rows={5} indent={false} />)

		const root = present(container.firstElementChild, 'skeleton')

		expect(Array.from(root.children, spacers)).toStrictEqual([0, 0, 0, 0, 0])
	})
})

describe('Tree focus on a close', () => {
	it.each([true, false])(
		'gives the focus to the branch row when a caller closes the group that holds it (animate=%s)',
		(animate) => {
			const files = (open: boolean) => (
				<Tree aria-label="Files" animate={animate}>
					<TreeItem label="src" open={open}>
						<TreeItem label="a.ts" />
					</TreeItem>
				</Tree>
			)

			const { rerender } = renderUI(files(true))

			act(() => screen.getByRole('treeitem', { name: 'a.ts' }).focus())

			rerender(files(false))

			expect(screen.getByRole('treeitem', { name: 'src' })).toHaveFocus()
		},
	)
})
