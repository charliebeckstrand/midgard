import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type {
	ContextMenuEntry,
	ContextMenuItem,
	ContextMenuProps,
} from '../../components/context-menu'
import { ContextMenu, ContextMenuList } from '../../components/context-menu'
import {
	mergeContextMenuItems,
	resolveContextMenuEntries,
} from '../../components/context-menu/context-menu-merge'
import { Menu, MenuContent } from '../../components/menu'
import { act, bySlot, fireEvent, noop, renderUI, screen } from '../helpers'

const defaults: [ContextMenuItem, ContextMenuItem] = [
	{ key: 'a', label: 'Alpha', onAction: noop },
	{ key: 'b', label: 'Bravo', onAction: noop },
]

/** One custom item, for the cases that add a custom block to the defaults. */
const custom: ContextMenuItem = { key: 'c', label: 'Custom', onAction: noop }

/** Each entry as its key, or `|` for a separator, so the case reads where each rule falls. */
const shape = (entries: ContextMenuEntry[]) =>
	entries.map((entry) => ('separator' in entry ? '|' : entry.key))

/** The visible label of every open menu item, in DOM order. */
const menuItemLabels = (): string[] =>
	screen.getAllByRole('menuitem').map((item) => item.textContent ?? '')

describe('resolveContextMenuEntries', () => {
	it('returns the defaults alone when no config is given', () => {
		expect(resolveContextMenuEntries(undefined, defaults)).toEqual(defaults)
	})

	it('drops the defaults when insert is "replace"', () => {
		const items: ContextMenuItem[] = [custom]

		expect(resolveContextMenuEntries({ items, insert: 'replace' }, defaults)).toEqual(items)
	})

	it('places a separator between the defaults and custom items when both show', () => {
		const items: ContextMenuItem[] = [custom]

		const entries = resolveContextMenuEntries({ items }, defaults)

		expect(entries).toHaveLength(4)

		expect(entries[2]).toMatchObject({ separator: true })

		// Default order: defaults first, then the separator, then the custom block.
		expect(entries[0]).toBe(defaults[0])

		expect(entries[3]).toBe(items[0])
	})

	it('orders the custom items before the defaults when insert is "before"', () => {
		const items: ContextMenuItem[] = [custom]

		const entries = resolveContextMenuEntries({ items, insert: 'before' }, defaults)

		expect(entries[0]).toBe(items[0])

		expect(entries[1]).toMatchObject({ separator: true })

		expect(entries[2]).toBe(defaults[0])
	})

	it('keys its own separator apart from the separators in merged defaults', () => {
		const merged = mergeContextMenuItems([[defaults[0]], [defaults[1]]])

		const entries = resolveContextMenuEntries({ items: [custom] }, merged)

		const keys = entries.map((entry) => entry.key)

		expect(new Set(keys).size).toBe(keys.length)
	})

	it('keys the separators apart when the defaults and the custom items are both merged', () => {
		const item = (key: string): ContextMenuItem => ({ key, label: key, onAction: noop })

		const entries = resolveContextMenuEntries(
			{ items: mergeContextMenuItems([[item('c')], [item('d')]]) },
			mergeContextMenuItems([[item('a')], [item('b')]]),
		)

		const keys = entries.map((entry) => entry.key)

		expect(keys).toHaveLength(7)

		expect(new Set(keys).size).toBe(keys.length)
	})

	// A rule at the edge of a group would lead, trail, or double at the join.
	it.each([
		['after', ['a', 'b', '|', 'c']],
		['before', ['c', '|', 'a', 'b']],
	] as const)('drops the separators at the edges of each group (insert %s)', (insert, expected) => {
		const items: ContextMenuEntry[] = [
			{ key: 'lead', separator: true },
			custom,
			{ key: 'trail', separator: true },
		]

		const entries = resolveContextMenuEntries({ items, insert }, [
			...defaults,
			{ key: 'end', separator: true },
		])

		expect(shape(entries)).toEqual(expected)
	})

	it('treats a group of separators only as empty', () => {
		expect(
			resolveContextMenuEntries({ items: [{ key: 'rule', separator: true }] }, defaults),
		).toEqual(defaults)
	})

	it.each(['after', 'before'] as const)(
		'replaces a default in its place with a custom item of its key (insert %s)',
		(insert) => {
			const own: ContextMenuItem = { key: 'a', label: 'Own alpha', onAction: noop }

			const entries = resolveContextMenuEntries({ items: [own], insert }, defaults)

			// The custom group is empty once its one item replaces a default, so no rule joins it.
			expect(entries).toEqual([own, defaults[1]])
		},
	)

	it('keeps the other custom items in the custom group beside a replacement', () => {
		const own: ContextMenuItem = { key: 'b', label: 'Own bravo', onAction: noop }

		const entries = resolveContextMenuEntries({ items: [custom, own] }, defaults)

		expect(shape(entries)).toEqual(['a', 'b', '|', 'c'])

		expect(entries[1]).toBe(own)
	})

	it('leaves one separator where a replacement goes from between two', () => {
		const own: ContextMenuItem = { key: 'a', label: 'Own alpha', onAction: noop }

		const tail: ContextMenuItem = { key: 'd', label: 'Delta', onAction: noop }

		const entries = resolveContextMenuEntries(
			{
				items: [custom, { key: 'r1', separator: true }, own, { key: 'r2', separator: true }, tail],
			},
			defaults,
		)

		expect(shape(entries)).toEqual(['a', 'b', '|', 'c', '|', 'd'])
	})

	it('renders one row for each key when a custom item repeats a default key', () => {
		const entries = resolveContextMenuEntries(
			{ items: [{ key: 'a', label: 'Own alpha', onAction: noop }, custom] },
			mergeContextMenuItems([[defaults[0]], [defaults[1]]]),
		)

		const keys = entries.map((entry) => entry.key)

		expect(new Set(keys).size).toBe(keys.length)
	})

	it('replaces a default submenu with a custom item of its key, and not its nested rows', () => {
		const submenu: ContextMenuEntry = {
			key: 'sort',
			label: 'Sort',
			items: [{ key: 'asc', label: 'Ascending', onAction: noop }],
		}

		const nested: ContextMenuItem = { key: 'asc', label: 'Own ascending', onAction: noop }

		const own: ContextMenuItem = { key: 'sort', label: 'Own sort', onAction: noop }

		expect(resolveContextMenuEntries({ items: [nested] }, [submenu])).toEqual([
			submenu,
			{ key: 'asc:separator', separator: true },
			nested,
		])

		expect(resolveContextMenuEntries({ items: [own] }, [submenu])).toEqual([own])
	})

	it('replaces nothing when insert is "replace", so the custom item stays', () => {
		const own: ContextMenuItem = { key: 'a', label: 'Own alpha', onAction: noop }

		expect(resolveContextMenuEntries({ items: [own], insert: 'replace' }, defaults)).toEqual([own])
	})

	it('leaves the defaults whole beside a custom item with no key', () => {
		const bare: ContextMenuItem = { label: 'Bare', onAction: noop }

		expect(resolveContextMenuEntries({ items: [bare] }, defaults)).toEqual([
			...defaults,
			{ separator: true },
			bare,
		])
	})

	it('inserts no separator when only one group is present', () => {
		expect(resolveContextMenuEntries({ items: [] }, defaults)).toEqual(defaults)

		expect(
			resolveContextMenuEntries({ items: defaults, insert: 'replace' }, []),
		).not.toContainEqual(expect.objectContaining({ separator: true }))
	})
})

describe('mergeContextMenuItems', () => {
	it('joins non-empty groups with a separator between each', () => {
		const merged = mergeContextMenuItems([[defaults[0]], [], [defaults[1]]])

		expect(merged).toHaveLength(3)

		expect(merged[1]).toMatchObject({ separator: true })
	})

	it('is empty for all-empty groups, so the host leaves the native menu alone', () => {
		expect(mergeContextMenuItems([[], []])).toEqual([])
	})

	it('drops a group that holds only separators, so no rule doubles', () => {
		const merged = mergeContextMenuItems([
			[defaults[0]],
			[{ key: 'rule', separator: true }],
			[defaults[1]],
		])

		expect(shape(merged)).toEqual(['a', '|', 'b'])
	})

	it('drops the separators at the edges of each group, so no rule leads, trails, or doubles', () => {
		const merged = mergeContextMenuItems([
			[{ separator: true }, defaults[0], { separator: true }],
			[{ separator: true }, defaults[1], { separator: true }],
		])

		expect(shape(merged)).toEqual(['a', '|', 'b'])
	})

	it('keeps a separator between two items of one group', () => {
		expect(shape(mergeContextMenuItems([[defaults[0], { separator: true }, defaults[1]]]))).toEqual(
			['a', '|', 'b'],
		)
	})
})

describe('ContextMenu', () => {
	const surface = <div data-testid="surface">Right-click</div>

	it('opens the default items on a right-click', () => {
		renderUI(<ContextMenu defaults={defaults}>{surface}</ContextMenu>)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(screen.getByRole('menuitem', { name: 'Alpha' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Bravo' })).toBeInTheDocument()
	})

	it('names the menu through its aria-label', () => {
		renderUI(
			<ContextMenu defaults={defaults} aria-label="Row actions">
				{surface}
			</ContextMenu>,
		)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(screen.getByRole('menu', { name: 'Row actions' })).toBeInTheDocument()
	})

	it('runs an item onAction and closes the menu', () => {
		const onAction = vi.fn()

		renderUI(
			<ContextMenu defaults={[{ key: 'a', label: 'Alpha', onAction }]}>{surface}</ContextMenu>,
		)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Alpha' }))

		expect(onAction).toHaveBeenCalledOnce()

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('reports the open and the close through onOpenChange', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<ContextMenu defaults={defaults} onOpenChange={onOpenChange}>
				{surface}
			</ContextMenu>,
		)

		expect(onOpenChange).not.toHaveBeenCalled()

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Alpha' }))

		expect(onOpenChange).toHaveBeenLastCalledWith(false)

		expect(onOpenChange).toHaveBeenCalledTimes(2)
	})

	it('merges custom items after the defaults with a separator between', () => {
		renderUI(
			<ContextMenu defaults={defaults} items={[custom]}>
				{surface}
			</ContextMenu>,
		)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(menuItemLabels()).toEqual(['Alpha', 'Bravo', 'Custom'])

		expect(bySlot(document.body, 'menu-separator')).toBeInTheDocument()
	})

	it('shows only the custom items when insert is "replace"', () => {
		renderUI(
			<ContextMenu defaults={defaults} items={[custom]} insert="replace">
				{surface}
			</ContextMenu>,
		)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(menuItemLabels()).toEqual(['Custom'])
	})

	it('takes separators and submenus in its defaults and its custom items', () => {
		renderUI(
			<ContextMenu
				defaults={[
					{ key: 'a', label: 'Alpha', onAction: noop },
					{ key: 'rule', separator: true },
					{ key: 'b', label: 'Bravo', onAction: noop },
				]}
				items={[
					{
						key: 'sort',
						label: 'Sort',
						items: [{ key: 'asc', label: 'Ascending', onAction: noop }],
					},
				]}
			>
				{surface}
			</ContextMenu>,
		)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(menuItemLabels()).toEqual(['Alpha', 'Bravo', 'Sort'])

		// One rule inside the defaults, and one between the defaults and the custom block.
		expect(document.body.querySelectorAll('[data-slot="menu-separator"]')).toHaveLength(2)

		expect(screen.getByRole('menuitem', { name: 'Sort' })).toHaveAttribute('aria-haspopup', 'menu')
	})
})

describe('ContextMenu across a toggle', () => {
	const surface = <div data-testid="surface">Right-click</div>

	/** A child with its own state, so a remount shows as a reset count. */
	function Counter() {
		const [count, setCount] = useState(0)

		return (
			<button type="button" onClick={() => setCount((prev) => prev + 1)}>
				{`Count ${count}`}
			</button>
		)
	}

	/** The two ways the menu turns off: `disabled`, or no entries to show. */
	const toggles: [string, Partial<ContextMenuProps>][] = [
		['disabled turns on', { disabled: true }],
		['the entries cross zero', { defaults: [] }],
	]

	it.each(toggles)('keeps the content and its state when %s', (_, off) => {
		const { rerender } = renderUI(
			<ContextMenu defaults={defaults}>
				<Counter />
			</ContextMenu>,
		)

		const counter = screen.getByRole('button')

		fireEvent.click(counter)

		rerender(
			<ContextMenu defaults={defaults} {...off}>
				<Counter />
			</ContextMenu>,
		)

		expect(screen.getByRole('button')).toBe(counter)

		expect(counter).toHaveTextContent('Count 1')

		// The menu is off, so the browser's native menu opens.
		expect(fireEvent.contextMenu(counter)).toBe(true)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		rerender(
			<ContextMenu defaults={defaults}>
				<Counter />
			</ContextMenu>,
		)

		expect(screen.getByRole('button')).toBe(counter)

		expect(counter).toHaveTextContent('Count 1')

		fireEvent.contextMenu(counter)

		expect(screen.getByRole('menu')).toBeInTheDocument()
	})

	it.each(toggles)('closes the open menu when %s, and does not open it again', (_, off) => {
		const { rerender } = renderUI(<ContextMenu defaults={defaults}>{surface}</ContextMenu>)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(screen.getByRole('menu')).toBeInTheDocument()

		rerender(
			<ContextMenu defaults={defaults} {...off}>
				{surface}
			</ContextMenu>,
		)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		rerender(<ContextMenu defaults={defaults}>{surface}</ContextMenu>)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it.each(toggles)('reports the close after the render when %s', (_, off) => {
		const error = vi.spyOn(console, 'error').mockImplementation(noop)

		const reported: boolean[] = []

		/** A row that keeps the open state of its menu, as the TSDoc of `onOpenChange` suggests. */
		function Row({ menu }: { menu: Partial<ContextMenuProps> }) {
			const [open, setOpen] = useState(false)

			const report = (next: boolean) => {
				reported.push(next)

				setOpen(next)
			}

			return (
				<ContextMenu defaults={defaults} {...menu} onOpenChange={report}>
					<div data-testid="surface" data-open={open || undefined}>
						Right-click
					</div>
				</ContextMenu>
			)
		}

		const { rerender } = renderUI(<Row menu={{}} />)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(screen.getByTestId('surface')).toHaveAttribute('data-open')

		rerender(<Row menu={off} />)

		expect(reported).toEqual([true, false])

		expect(screen.getByTestId('surface')).not.toHaveAttribute('data-open')

		expect(error).not.toHaveBeenCalled()

		error.mockRestore()
	})

	it.each(toggles)('keeps the className on the wrapper when %s', (_, off) => {
		renderUI(
			<ContextMenu defaults={defaults} className="surface-tone" {...off}>
				{surface}
			</ContextMenu>,
		)

		expect(screen.getByTestId('surface').parentElement).toHaveClass('surface-tone')
	})
})

describe('ContextMenu focus restore', () => {
	/** A context menu over a focused field, so each case knows where focus started. */
	const renderFocusedField = () => {
		renderUI(
			<ContextMenu defaults={defaults}>
				<input aria-label="Field" />
			</ContextMenu>,
		)

		const field = screen.getByRole('textbox', { name: 'Field' })

		act(() => field.focus())

		return field
	}

	/** Closes the open menu with Escape from its panel, which holds focus. */
	const closeWithEscape = vi.defineHelper(() => {
		const menu = screen.getByRole('menu')

		expect(menu).toContainElement(document.activeElement as HTMLElement)

		fireEvent.keyDown(menu, { key: 'Escape' })

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it.each([
		['the ContextMenu key', { key: 'ContextMenu' }],
		['Shift+F10', { key: 'F10', shiftKey: true }],
	])('returns focus to the field after a menu that %s opened closes', (_, key) => {
		const field = renderFocusedField()

		// The browser fires the contextmenu event on the focused element after the key.
		fireEvent.keyDown(field, key)

		fireEvent.contextMenu(field)

		closeWithEscape()

		expect(field).toHaveFocus()
	})

	it('returns focus to a tab stop that holds a control, not to the control', () => {
		renderUI(
			<ContextMenu defaults={defaults}>
				{/* biome-ignore lint/a11y/noNoninteractiveTabindex: a tab stop that holds a control, as ChatMessageMenu makes a bubble, is the case under test */}
				<div data-testid="group" tabIndex={0}>
					<button type="button">Inner</button>
				</div>
			</ContextMenu>,
		)

		const group = screen.getByTestId('group')

		act(() => group.focus())

		fireEvent.keyDown(group, { key: 'ContextMenu' })

		fireEvent.contextMenu(group)

		closeWithEscape()

		expect(group).toHaveFocus()
	})

	// A press comes before each pointer contextmenu event. A plain F10 is no
	// context-menu key, so it records no opener.
	it.each([
		['the pointer', (field: HTMLElement) => fireEvent.pointerDown(field, { button: 2 })],
		[
			'a right-click after a plain F10',
			(field: HTMLElement) => fireEvent.keyDown(field, { key: 'F10' }),
		],
	])('leaves focus alone after a menu that %s opened closes', (_, before) => {
		const field = renderFocusedField()

		before(field)

		fireEvent.contextMenu(field)

		closeWithEscape()

		expect(field).not.toHaveFocus()
	})
})

describe('ContextMenuList submenus', () => {
	/** A right-click surface rendering `entries` through the shared list renderer. */
	const Harness = ({ entries }: { entries: ContextMenuEntry[] }) => (
		<Menu>
			<div data-testid="surface">Right-click</div>

			<MenuContent>
				<ContextMenuList items={entries} />
			</MenuContent>
		</Menu>
	)

	const open = (entries: ContextMenuEntry[]) => {
		renderUI(<Harness entries={entries} />)

		fireEvent.contextMenu(screen.getByTestId('surface'))
	}

	const pinEntries = (onAction = noop): ContextMenuEntry[] => [
		{
			key: 'pin',
			label: 'Pin',
			items: [
				{ key: 'pin-left', label: 'Pin left', onAction },
				{ key: 'pin-right', label: 'Pin right', onAction: noop },
			],
		},
	]

	/** The pointer settles on `row`. A menu reads its cursor from this arrival. */
	const settle = (row: HTMLElement) => fireEvent.pointerMove(row, { pointerType: 'mouse' })

	it('renders a submenu entry as one parent row, its own rows withheld until opened', () => {
		open(pinEntries())

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		expect(trigger).toHaveAttribute('aria-haspopup', 'menu')

		expect(trigger).toBeCollapsed()

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()
	})

	it('carries the roving cursor with the pointer, one row lit at a time', () => {
		open([...pinEntries(), { key: 'copy', label: 'Copy', onAction: noop }])

		const copy = screen.getByRole('menuitem', { name: 'Copy' })

		// No dwell on the cursor: the row under the pointer takes it outright, so a
		// menu never shows a hover wash beside a stale focus ring.
		settle(copy)

		expect(copy).toHaveFocus()

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		settle(trigger)

		// Hover is not a commitment either: it leaves the cursor on the parent row
		// rather than seating it inside the panel it just opened.
		expect(trigger).toHaveFocus()
	})

	it('carries the open panel from row to row, and clears it on a plain one', () => {
		open([
			...pinEntries(),
			{ key: 'sort', label: 'Sort', items: [{ key: 'asc', label: 'Ascending' }] },
			{ key: 'copy', label: 'Copy', onAction: noop },
		])

		settle(screen.getByRole('menuitem', { name: 'Pin' }))

		expect(screen.getByRole('menuitem', { name: 'Pin left' })).toBeInTheDocument()

		// One panel to a level, and it changes hands with the cursor.
		settle(screen.getByRole('menuitem', { name: 'Sort' }))

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Ascending' })).toBeInTheDocument()

		// A row with no submenu of its own leaves the level bare.
		settle(screen.getByRole('menuitem', { name: 'Copy' }))

		expect(screen.queryByRole('menuitem', { name: 'Ascending' })).not.toBeInTheDocument()
	})

	it('opens on Enter and seats focus on the first row', () => {
		open(pinEntries())

		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin' }), { key: 'Enter' })

		expect(screen.getByRole('menuitem', { name: 'Pin left' })).toHaveFocus()
	})

	// The arrows follow the reading direction, not the side the panel takes
	// (WAI-ARIA APG, Radix, React Aria).
	it('opens on ArrowRight onto the first row, and closes on the back arrow', () => {
		open(pinEntries())

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		fireEvent.keyDown(trigger, { key: 'ArrowRight' })

		expect(screen.getByRole('menuitem', { name: 'Pin left' })).toHaveFocus()

		// ArrowLeft steps back out whatever side the panel took (WAI-ARIA APG).
		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin left' }), { key: 'ArrowLeft' })

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()

		expect(trigger).toHaveFocus()
	})

	it('closes when the roving cursor moves off the parent row', () => {
		open([...pinEntries(), { key: 'copy', label: 'Copy', onAction: noop }])

		// Hover-opened, so the cursor is still on the parent row rather than inside
		// the panel.
		settle(screen.getByRole('menuitem', { name: 'Pin' }))

		expect(screen.getByRole('menuitem', { name: 'Pin left' })).toBeInTheDocument()

		// Roving on to the next row collapses the submenu behind it. Focus is moved
		// directly rather than by arrow: the mocked floating engine renders the
		// panel inline here, so the parent's roving would step into its rows.
		act(() => screen.getByRole('menuitem', { name: 'Copy' }).focus())

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()
	})

	it('runs a submenu row and closes the whole menu', () => {
		const onAction = vi.fn()

		open(pinEntries(onAction))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Pin' }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Pin left' }))

		expect(onAction).toHaveBeenCalledOnce()

		// Selecting inside a submenu dismisses the menu it hangs off, not just itself.
		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('holds Tab inside the menu, cycling its rows', () => {
		open([
			{ key: 'copy', label: 'Copy', onAction: noop },
			{ key: 'paste', label: 'Paste', onAction: noop },
		])

		const menu = screen.getByRole('menu')

		fireEvent.keyDown(menu, { key: 'Tab' })

		expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()

		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Copy' }), { key: 'Tab' })

		expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()

		// Wraps at the end rather than carrying focus out to the page behind.
		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Paste' }), { key: 'Tab' })

		expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()

		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Copy' }), {
			key: 'Tab',
			shiftKey: true,
		})

		expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus()
	})

	it('holds Tab inside an open submenu, not spilling back to the parent menu', () => {
		open(pinEntries())

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		fireEvent.keyDown(trigger, { key: 'Enter' })

		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin left' }), { key: 'Tab' })

		expect(screen.getByRole('menuitem', { name: 'Pin right' })).toHaveFocus()

		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin right' }), { key: 'Tab' })

		expect(screen.getByRole('menuitem', { name: 'Pin left' })).toHaveFocus()
	})

	it('keeps arrow roving inside the submenu, off the parent menu', () => {
		open([...pinEntries(), { key: 'copy', label: 'Copy', onAction: noop }])

		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin' }), { key: 'Enter' })

		// The panel portals out but stays a React child of its parent row, so its
		// keystrokes must not reach the enclosing menu's roving.
		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin left' }), { key: 'ArrowDown' })

		expect(screen.getByRole('menuitem', { name: 'Pin right' })).toHaveFocus()
	})

	it('hands the arrows to a hover-opened submenu, and Escape hands them back', () => {
		open([...pinEntries(), { key: 'copy', label: 'Copy', onAction: noop }])

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		settle(trigger)

		// Hover left the cursor on the parent row. The arrows still belong to the
		// panel it opened: roving on through the menu would strand it open behind
		// the cursor.
		fireEvent.keyDown(trigger, { key: 'ArrowDown' })

		expect(screen.getByRole('menuitem', { name: 'Pin left' })).toHaveFocus()

		// And they stay there, wrapping the submenu's own rows rather than escaping
		// into the menu below.
		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin left' }), { key: 'ArrowUp' })

		expect(screen.getByRole('menuitem', { name: 'Pin right' })).toHaveFocus()

		// `Escape` is the way out: the submenu closes and the menu it hangs off
		// takes the arrows back.
		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin right' }), { key: 'Escape' })

		expect(trigger).toHaveFocus()

		fireEvent.keyDown(trigger, { key: 'ArrowDown' })

		expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()
	})

	it('enters a hover-opened submenu at its last row on ArrowUp', () => {
		open(pinEntries())

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		settle(trigger)

		fireEvent.keyDown(trigger, { key: 'ArrowUp' })

		expect(screen.getByRole('menuitem', { name: 'Pin right' })).toHaveFocus()
	})

	it('seats focus on the first row when Enter lands on an already-open submenu', () => {
		open(pinEntries())

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		settle(trigger)

		// The panel is already up, so no mount is left to seat focus on. The open
		// path takes focus now, and arms no flag for the next mount.
		fireEvent.keyDown(trigger, { key: 'Enter' })

		expect(screen.getByRole('menuitem', { name: 'Pin left' })).toHaveFocus()
	})

	it('closes only the submenu on Escape, the menu behind it on the next press', () => {
		open(pinEntries())

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		fireEvent.keyDown(trigger, { key: 'Enter' })

		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Pin left' }), { key: 'Escape' })

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()

		// The menu it hangs off survives, with the cursor back on its parent row.
		expect(trigger).toHaveFocus()

		fireEvent.keyDown(trigger, { key: 'Escape' })

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('closes a hover-opened submenu on Escape from its parent row', () => {
		open(pinEntries())

		const trigger = screen.getByRole('menuitem', { name: 'Pin' })

		settle(trigger)

		fireEvent.keyDown(trigger, { key: 'Escape' })

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()

		expect(screen.getByRole('menu')).toBeInTheDocument()
	})

	it('nests a submenu within a submenu', () => {
		open([
			{
				key: 'outer',
				label: 'Outer',
				items: [{ key: 'inner', label: 'Inner', items: [{ key: 'leaf', label: 'Leaf' }] }],
			},
		])

		fireEvent.click(screen.getByRole('menuitem', { name: 'Outer' }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Inner' }))

		expect(screen.getByRole('menuitem', { name: 'Leaf' })).toBeInTheDocument()
	})

	it('never opens a disabled submenu', () => {
		open([
			{ key: 'pin', label: 'Pin', disabled: true, items: [{ key: 'left', label: 'Pin left' }] },
		])

		const trigger = screen.getByRole('menuitem', { name: 'Pin', hidden: true })

		fireEvent.click(trigger)

		fireEvent.keyDown(trigger, { key: 'Enter' })

		expect(screen.queryByRole('menuitem', { name: 'Pin left' })).not.toBeInTheDocument()
	})
})
