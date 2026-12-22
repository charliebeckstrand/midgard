import '../setup/grid-modules'
import type { Active, ClientRect, DroppableContainer, Over, UniqueIdentifier } from '@dnd-kit/core'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridColumnGroup } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import type { ZoneMap } from '../../modules/grid/engine/grid-zone/map'
import {
	GROUP_PREFIX,
	UNGROUPED,
	addGroupTo,
	assignColumn,
	buildManagerZones,
	findZoneId,
	isGroupDragId,
	moveBetweenZones,
	patchGroupIn,
	removeGroupFrom,
	reorderGroups,
	settleDragEnd,
	zoneDropId,
	zoneMapToStores,
} from '../../modules/grid/engine/grid-zone/map'
import {
	GridGroupManager,
	groupAwareKeyboardCoordinates,
	groupManagerAnnouncements,
} from '../../modules/grid/grid-group-manager'
import { GridManagerGrip } from '../../modules/grid/grid-manager-grip'
import { ControlScope } from '../../primitives/control/context'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { act, fireEvent, renderUI, screen } from '../helpers'
import { lift } from '../helpers/sortable-harness'

describe('group manager reducers', () => {
	const groups: GridColumnGroup[] = [
		{ id: 'g1', title: 'One', columns: ['a', 'b'] },
		{ id: 'g2', title: 'Two', columns: ['c'] },
	]

	it('appends a new group', () => {
		const next = addGroupTo(groups, { id: 'g3', columns: [] })

		expect(next).toHaveLength(3)

		expect(next[2]?.id).toBe('g3')
	})

	it('removes a group by id', () => {
		expect(removeGroupFrom(groups, 'g1').map((g) => g.id)).toEqual(['g2'])
	})

	it('renames and recolors a group without touching others', () => {
		expect(patchGroupIn(groups, 'g1', { title: 'Renamed' })[0]?.title).toBe('Renamed')

		expect(patchGroupIn(groups, 'g2', { color: 'violet' })[1]?.color).toBe('violet')

		expect(patchGroupIn(groups, 'g2', { color: 'violet' })[0]).toBe(groups[0])
	})

	it('moves a column into a group, pulling it from any prior group', () => {
		const next = assignColumn(groups, 'a', 'g2')

		expect(next[0]?.columns).toEqual(['b'])

		expect(next[1]?.columns).toEqual(['c', 'a'])
	})

	it('removes a column from all groups when ungrouped', () => {
		const next = assignColumn(groups, 'a', null)

		expect(next[0]?.columns).toEqual(['b'])
	})

	it('reorders the groups array, moving a group to another’s slot', () => {
		expect(reorderGroups(groups, 'g2', 'g1').map((g) => g.id)).toEqual(['g2', 'g1'])

		// A missing id or a no-op returns the array unchanged (same reference).
		expect(reorderGroups(groups, 'g1', 'g1')).toBe(groups)

		expect(reorderGroups(groups, 'missing', 'g1')).toBe(groups)
	})

	it('reorders in either direction, taking the target’s index after the pull', () => {
		// Three groups separate a remove-then-insert from an insert-then-remove;
		// two cannot. This is the `arrayMove` contract the engine now inlines.
		const three: GridColumnGroup[] = [...groups, { id: 'g3', title: 'Three', columns: [] }]

		expect(reorderGroups(three, 'g1', 'g3').map((g) => g.id)).toEqual(['g2', 'g3', 'g1'])

		expect(reorderGroups(three, 'g3', 'g1').map((g) => g.id)).toEqual(['g3', 'g1', 'g2'])

		// The source array is never mutated.
		expect(three.map((g) => g.id)).toEqual(['g1', 'g2', 'g3'])
	})

	it('partitions orderable columns into group zones and an ungrouped pool', () => {
		const zones = buildManagerZones(groups, ['a', 'b', 'c', 'd'])

		expect(zones.map((z) => z.id)).toEqual(['g1', 'g2', UNGROUPED])

		expect(zones[0]?.columnIds).toEqual(['a', 'b'])

		expect(zones[2]?.columnIds).toEqual(['d'])
	})

	it('puts a shared column only in the zone of the group that owns it', () => {
		const shared: GridColumnGroup[] = [
			{ id: 'a', columns: ['x', 'y'] },
			{ id: 'b', columns: ['y', 'z'] },
		]

		const zones = buildManagerZones(shared, ['x', 'y', 'z', 'w'])

		// The first group that lists `y` owns it, as in the header band.
		expect(zones.map((z) => z.columnIds)).toEqual([['x', 'y'], ['z'], ['w']])
	})
})

describe('group manager drag helpers', () => {
	const map: ZoneMap = { g: ['a', 'b'], [UNGROUPED]: ['c', 'd'] }

	it('finds the zone owning a column, and a zone id itself', () => {
		expect(findZoneId(map, 'a')).toBe('g')

		expect(findZoneId(map, 'd')).toBe(UNGROUPED)

		// A drop on the zone droppable (e.g. an empty zone) resolves to that zone.
		expect(findZoneId(map, zoneDropId('g'))).toBe('g')

		expect(findZoneId(map, 'missing')).toBeUndefined()
	})

	it('keeps a column apart from a group that shares its id', () => {
		// Column 'g' sits in the pool, beside the group 'g'.
		const shared: ZoneMap = { g: ['a'], [UNGROUPED]: ['g', 'c'] }

		expect(findZoneId(shared, 'g')).toBe(UNGROUPED)

		// A drop onto column 'g' moves 'a' to its slot in the pool.
		expect(moveBetweenZones(shared, 'a', 'g', false)).toEqual({
			g: [],
			[UNGROUPED]: ['a', 'g', 'c'],
		})
	})

	it('names no zone for a column id that is a key of every object', () => {
		expect(findZoneId(map, 'constructor')).toBeUndefined()

		expect(findZoneId(map, zoneDropId('constructor'))).toBeUndefined()
	})

	it('reads a column whose id opens with group: as a column', () => {
		expect(isGroupDragId('group:x')).toBe(false)

		expect(isGroupDragId(`${GROUP_PREFIX}x`)).toBe(true)
	})

	it('moves a column into another zone at the over-item slot', () => {
		// Drop 'c' onto 'a' (top half) → into g before 'a'.
		expect(moveBetweenZones(map, 'c', 'a', false)).toEqual({
			g: ['c', 'a', 'b'],
			[UNGROUPED]: ['d'],
		})

		// Below the over-item's midpoint inserts after it.
		expect(moveBetweenZones(map, 'c', 'a', true)).toEqual({
			g: ['a', 'c', 'b'],
			[UNGROUPED]: ['d'],
		})
	})

	it('appends when dropped on the target zone id itself', () => {
		expect(moveBetweenZones(map, 'c', zoneDropId('g'), false)).toEqual({
			g: ['a', 'b', 'c'],
			[UNGROUPED]: ['d'],
		})
	})

	it('is a no-op (same reference) for a within-zone move', () => {
		expect(moveBetweenZones(map, 'a', 'b', false)).toBe(map)
	})

	it('settles a same-zone reorder on drop, and leaves cross-zone maps untouched', () => {
		expect(settleDragEnd(map, 'd', 'c')).toEqual({ g: ['a', 'b'], [UNGROUPED]: ['d', 'c'] })

		// Dropped on the zone droppable → move to the end.
		expect(settleDragEnd(map, 'a', zoneDropId('g'))).toEqual({
			g: ['b', 'a'],
			[UNGROUPED]: ['c', 'd'],
		})

		// Cross-zone (already applied live in onDragOver) → unchanged.
		expect(settleDragEnd(map, 'a', 'c')).toBe(map)

		// A two-column zone cannot separate "to the end" from "swap with the last".
		expect(settleDragEnd({ g: ['a', 'b', 'c'] }, 'a', zoneDropId('g'))).toEqual({
			g: ['b', 'c', 'a'],
		})
	})

	// The menu path of the move keeps the slot of a member that the filter
	// hides, and the drop agrees with it.
	it('keeps the slot of a member that the filter hides', () => {
		const pool = { [UNGROUPED]: ['first', 'last', 'email', 'phone'] }

		const shown = (id: string) => id !== 'last'

		expect(settleDragEnd(pool, 'first', 'email', shown)).toEqual({
			[UNGROUPED]: ['email', 'last', 'first', 'phone'],
		})

		expect(settleDragEnd(pool, 'first', zoneDropId(UNGROUPED), shown)).toEqual({
			[UNGROUPED]: ['email', 'last', 'phone', 'first'],
		})
	})
})

describe('zoneMapToStores', () => {
	const groups: GridColumnGroup[] = [{ id: 'g', title: 'G', columns: ['a', 'b'] }]

	const order = ['a', 'b', 'c', 'd']

	const orderableIds = ['a', 'b', 'c', 'd']

	it('rebuilds group membership + order and reorders the ungrouped pool', () => {
		// 'b' moved out to ungrouped between c and d; 'a' stays in g.
		const map: ZoneMap = { g: ['a'], [UNGROUPED]: ['c', 'b', 'd'] }

		const next = zoneMapToStores(groups, order, orderableIds, map)

		expect(next.groups[0]?.columns).toEqual(['a'])

		// The ungrouped ids are spliced back in their new order, holding 'a' (grouped).
		expect(next.order).toEqual(['a', 'c', 'b', 'd'])
	})

	it('captures a column pulled into a group', () => {
		const map: ZoneMap = { g: ['a', 'b', 'c'], [UNGROUPED]: ['d'] }

		const next = zoneMapToStores(groups, order, orderableIds, map)

		expect(next.groups[0]?.columns).toEqual(['a', 'b', 'c'])
	})

	describe('with a column that two groups list', () => {
		// 'a' and 'b' are each in one group, and 'c' is in both. The first group owns it.
		const shared: GridColumnGroup[] = [
			{ id: 'one', title: 'One', columns: ['c', 'a'] },
			{ id: 'two', title: 'Two', columns: ['c', 'b'] },
			{ id: 'three', title: 'Three', columns: [] },
		]

		it.each<[string, ZoneMap]>([
			['the pool', { one: ['a'], two: ['b'], three: [], [UNGROUPED]: ['c', 'd'] }],
			['a later group', { one: ['a'], two: ['b'], three: ['c'], [UNGROUPED]: ['d'] }],
		])('holds the column where a drop puts it: %s', (_name, map) => {
			const next = zoneMapToStores(shared, order, orderableIds, map)

			// The zones of the next groups are the zones of the drop.
			expect(
				Object.fromEntries(
					buildManagerZones(next.groups, next.order as string[]).map((zone) => [
						zone.id,
						zone.columnIds,
					]),
				),
			).toEqual(map)
		})

		it('keeps the groups when the drop changes only the pool', () => {
			const map: ZoneMap = { one: ['c', 'a'], two: ['b'], three: [], [UNGROUPED]: ['d'] }

			expect(zoneMapToStores(shared, order, orderableIds, map).groups).toBe(shared)
		})
	})

	it('keeps a pinned member at its slot in its group', () => {
		// 'p' is pinned, so it is not orderable and its zone does not hold it.
		const pinnedGroups: GridColumnGroup[] = [{ id: 'g', title: 'G', columns: ['a', 'p', 'b'] }]

		const map: ZoneMap = { g: ['b', 'a'], [UNGROUPED]: ['c', 'd'] }

		const next = zoneMapToStores(pinnedGroups, order, orderableIds, map)

		expect(next.groups[0]?.columns).toEqual(['b', 'p', 'a'])
	})
})

describe('groupAwareKeyboardCoordinates', () => {
	// A stand-in for dnd-kit's DroppableContainersMap: the getter rebuilds the
	// scoped map via `droppableContainers.constructor`, so this must be a Map
	// subclass exposing `getEnabled()`.
	class FakeContainers extends Map<UniqueIdentifier, DroppableContainer> {
		getEnabled(): DroppableContainer[] {
			return [...this.values()]
		}
	}

	const rect = (top: number, height: number): ClientRect => ({
		top,
		left: 0,
		right: 200,
		bottom: top + height,
		width: 200,
		height,
	})

	function container(id: string, node: HTMLElement): DroppableContainer {
		// `data.current` present but without `sortable`, so dnd-kit's `hasSortableData`
		// guard reads it safely and returns false (no cross-container offset applied).
		return {
			id,
			key: id,
			disabled: false,
			node: { current: node },
			data: { current: {} },
		} as DroppableContainer
	}

	// A group (top 0, height 100) whose body holds column "a" (top 30), trailed by
	// a second group (top 110): the layout the grid manager renders. A Down press
	// while "group:g1" is lifted must step to "group:g2", not the nearer column.
	function context() {
		const nodes = new Map<string, HTMLElement>()

		const rects = new Map<UniqueIdentifier, ClientRect>()

		const containers = new FakeContainers()

		const add = (id: string, rect: ClientRect) => {
			const node = document.createElement('div')

			nodes.set(id, node)

			rects.set(id, rect)

			containers.set(id, container(id, node))
		}

		add(`${GROUP_PREFIX}g1`, rect(0, 100))

		add('a', rect(30, 20))

		add(`${GROUP_PREFIX}g2`, rect(110, 100))

		return {
			active: `${GROUP_PREFIX}g1` as UniqueIdentifier,
			currentCoordinates: { x: 0, y: 0 },
			context: {
				active: { id: `${GROUP_PREFIX}g1` },
				collisionRect: rect(0, 100),
				droppableRects: rects,
				droppableContainers: containers,
				over: null,
				scrollableAncestors: [],
			},
		}
	}

	const arrowDown = { code: 'ArrowDown', preventDefault: () => {} } as unknown as KeyboardEvent

	it('steps a lifted group to the next group, skipping the nearer column row', () => {
		// A hand-built minimal SensorContext, cast through unknown like the event above.
		const coords = groupAwareKeyboardCoordinates(
			arrowDown,
			context() as unknown as Parameters<typeof groupAwareKeyboardCoordinates>[1],
		)

		// The next group's top (110), not column "a" (30) that sits between them.
		expect(coords?.y).toBe(110)
	})
})

describe('Grid column-group editor', () => {
	type Row = { id: number; first: string; last: string; email: string }

	const rows: Row[] = [{ id: 1, first: 'Ada', last: 'Byron', email: 'ada@example.com' }]

	const columns: GridColumn<Row>[] = [
		{ id: 'first', title: 'First', cell: (row) => row.first },
		{ id: 'last', title: 'Last', cell: (row) => row.last },
		{ id: 'email', title: 'Email', cell: (row) => row.email },
	]

	function Harness() {
		const [groups, setGroups] = useState<GridColumnGroup[]>([])

		return (
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				columnGroups={{ value: groups, onValueChange: setGroups }}
				columnManager={{ toolbar: true, defaultOpen: true }}
			/>
		)
	}

	const band = (root: HTMLElement) =>
		root.querySelector<HTMLTableCellElement>('thead th[data-group-band]')

	/** Makes a new group and moves the First column into it through the move menu. */
	const groupFirst = () => {
		fireEvent.click(screen.getByRole('button', { name: 'New group' }))

		fireEvent.click(screen.getByRole('button', { name: 'Move First' }))

		fireEvent.click(screen.getByText('Move to “New group”'))
	}

	it('updates the band as it creates a group, moves a column into it, and renames it', () => {
		const { container } = renderUI(<Harness />)

		// No band yet: no group configured.
		expect(band(container)).toBeNull()

		// Move the "First" column into a new group via its accessible move menu.
		groupFirst()

		// The band now spans the grouped column.
		expect(band(container)?.textContent).toContain('New group')

		// Rename the group through its name input; the band follows.
		const nameInput = screen.getByLabelText('Group name for New group')

		fireEvent.change(nameInput, { target: { value: 'Identity' } })

		expect(band(container)?.textContent).toContain('Identity')
	})

	it('renders the group zones and the column rows as the items of lists', () => {
		renderUI(<Harness />)

		groupFirst()

		const zone = screen.getByLabelText('Group name for New group').closest('li')

		expect(zone?.parentElement?.tagName).toBe('UL')

		const row = screen.getByRole('button', { name: 'Move First' }).closest('li')

		expect(row?.parentElement?.tagName).toBe('UL')

		// The row is an item of the list in the zone of its group.
		expect(row?.parentElement?.closest('li')).toBe(zone)
	})

	it('checks a hideable=false row when the hidden set names its column', () => {
		const { container } = renderUI(
			<Grid
				columns={[
					...columns.slice(0, 2),
					{ id: 'email', title: 'Email', cell: (row) => row.email, hideable: false },
				]}
				rows={rows}
				getKey={(row) => row.id}
				columnGroups={{ defaultValue: [] }}
				columnManager={{
					toolbar: true,
					defaultOpen: true,
					defaultHidden: new Set(['last', 'email']),
				}}
			/>,
		)

		// The flag wins over the hidden set: the grid shows the column, and its row is
		// checked and disabled.
		const checkbox = screen.getByRole('checkbox', { name: 'Show Email' })

		expect(checkbox).toBeChecked()

		expect(checkbox).toBeDisabled()

		expect(screen.getByRole('checkbox', { name: 'Show Last' })).toBeUnchecked()

		const heads = Array.from(container.querySelectorAll('thead th')).map((th) => th.textContent)

		expect(heads.some((text) => text?.includes('Email'))).toBe(true)

		expect(heads.some((text) => text?.includes('Last'))).toBe(false)
	})

	it('narrows a zone to its matching members without touching membership', () => {
		const { container } = renderUI(<Harness />)

		// First and Last into the group; Email stays in the ungrouped pool.
		groupFirst()

		fireEvent.click(screen.getByRole('button', { name: 'Move Last' }))

		fireEvent.click(screen.getByText('Move to “New group”'))

		fireEvent.change(screen.getByRole('searchbox', { name: 'Filter columns' }), {
			target: { value: 'la' },
		})

		// Only the matching member of the group renders...
		expect(screen.getByRole('checkbox', { name: 'Show Last' })).toBeInTheDocument()

		expect(screen.queryByRole('checkbox', { name: 'Show First' })).toBeNull()

		// ...and a zone whose members all filter out reads as a search result, not as
		// an empty pool.
		expect(screen.getByText('No results')).toBeInTheDocument()

		expect(screen.queryByText('No ungrouped columns')).toBeNull()

		// The band still spans both members: filtering renders fewer rows, it never
		// commits a membership change.
		expect(band(container)?.colSpan).toBe(2)
	})

	it('seeds collapse from a controlled group’s defaultCollapsed on mount', () => {
		function CollapsedHarness() {
			const [groups, setGroups] = useState<GridColumnGroup[]>([
				{
					id: 'identity',
					title: 'Identity',
					columns: ['first', 'last'],
					collapsible: true,
					defaultCollapsed: true,
				},
			])

			return (
				<Grid
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					columnGroups={{ value: groups, onValueChange: setGroups }}
				/>
			)
		}

		renderUI(<CollapsedHarness />)

		// A controlled binding carries its groups in `value`, not `defaultValue`;
		// the collapse seed must read the effective initial groups so the band
		// mounts collapsed (offering to expand), not expanded.
		expect(
			screen.getByRole('button', { name: 'Identity columns', expanded: false }),
		).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Identity columns', expanded: true })).toBeNull()
	})

	it('removes a column from its group through the move menu', () => {
		const { container } = renderUI(<Harness />)

		groupFirst()

		expect(band(container)).not.toBeNull()

		// The menu of a grouped column offers no move to its own group.
		fireEvent.click(screen.getByRole('button', { name: 'Move First' }))

		expect(screen.queryByText('Move to “New group”')).toBeNull()

		fireEvent.click(screen.getByText('Remove from group'))

		// The band goes, and the group reads as empty rather than as a search result.
		expect(band(container)).toBeNull()

		expect(screen.getByText('No columns in this group')).toBeInTheDocument()
	})

	describe('the successor of a removed group', () => {
		function GroupsHarness() {
			const [groups, setGroups] = useState<GridColumnGroup[]>([
				{ id: 'one', title: 'One', columns: [] },
				{ id: 'two', title: 'Two', columns: [] },
				{ id: 'three', title: 'Three', columns: [] },
			])

			return (
				<Grid
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					columnGroups={{ value: groups, onValueChange: setGroups }}
					columnManager={{ toolbar: true, defaultOpen: true }}
				/>
			)
		}

		const remove = (group: string) =>
			fireEvent.click(screen.getByRole('button', { name: `Remove group ${group}` }))

		it('takes the name input of the next group', () => {
			renderUI(<GroupsHarness />)

			remove('Two')

			expect(screen.getByLabelText('Group name for Three')).toHaveFocus()
		})

		it('takes the name input of the previous group when no group follows', () => {
			renderUI(<GroupsHarness />)

			remove('Three')

			expect(screen.getByLabelText('Group name for Two')).toHaveFocus()
		})

		it('takes New group when no group is left', () => {
			renderUI(<GroupsHarness />)

			remove('One')

			remove('Two')

			remove('Three')

			expect(screen.getByRole('button', { name: 'New group' })).toHaveFocus()
		})
	})

	it('keeps focus on the Move trigger of a column that moves to another group', () => {
		// The "Move to" items sit in a floating-ui dropdown, so the harness commits
		// the move through the groups prop, as the item does.
		let setGroups: (groups: GridColumnGroup[]) => void = () => {}

		function MoveHarness() {
			const [groups, set] = useState<GridColumnGroup[]>([
				{ id: 'one', title: 'One', columns: [] },
				{ id: 'two', title: 'Two', columns: [] },
			])

			setGroups = set

			return (
				<Grid
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					columnGroups={{ value: groups, onValueChange: set }}
					columnManager={{ toolbar: true, defaultOpen: true }}
				/>
			)
		}

		renderUI(<MoveHarness />)

		const before = screen.getByRole('button', { name: 'Move First' })

		before.focus()

		act(() =>
			setGroups([
				{ id: 'one', title: 'One', columns: ['first'] },
				{ id: 'two', title: 'Two', columns: [] },
			]),
		)

		const after = screen.getByRole('button', { name: 'Move First' })

		// The row mounts again in the zone of its new group.
		expect(after).not.toBe(before)

		expect(after.closest('li')?.parentElement?.closest('li')).toBe(
			screen.getByLabelText('Group name for One').closest('li'),
		)

		expect(after).toHaveFocus()

		// And again when it leaves the group for the ungrouped pool.
		act(() =>
			setGroups([
				{ id: 'one', title: 'One', columns: [] },
				{ id: 'two', title: 'Two', columns: [] },
			]),
		)

		expect(screen.getByRole('button', { name: 'Move First' })).toHaveFocus()
	})

	it('offers no remove item for an ungrouped column', () => {
		renderUI(<Harness />)

		fireEvent.click(screen.getByRole('button', { name: 'New group' }))

		fireEvent.click(screen.getByRole('button', { name: 'Move Email' }))

		expect(screen.getByText('Move to “New group”')).toBeInTheDocument()

		expect(screen.queryByText('Remove from group')).toBeNull()
	})

	it('shows an empty name for a group whose title is not a string', () => {
		const groups: GridColumnGroup[] = [
			{ id: 'identity', title: <strong>Identity</strong>, columns: ['first'] },
		]

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				columnGroups={groups}
				columnManager={{ defaultOpen: true }}
			/>,
		)

		// The label falls back to the id, and the input holds no text to edit.
		expect(screen.getByLabelText('Group name for identity')).toHaveValue('')
	})

	it('withholds the move menu until a group exists', () => {
		renderUI(<Harness />)

		// No groups yet: nothing to move a column into.
		expect(screen.queryByRole('button', { name: /^Move / })).toBeNull()

		fireEvent.click(screen.getByRole('button', { name: 'New group' }))

		// Now the move menu appears on each column row.
		expect(screen.getAllByRole('button', { name: /^Move / }).length).toBeGreaterThan(0)
	})

	it('disables a color already taken by another group', () => {
		function ColoredHarness() {
			const [groups, setGroups] = useState<GridColumnGroup[]>([
				{ id: 'contact', title: 'Contact', color: 'blue', columns: ['first'] },
				{ id: 'org', title: 'Org', columns: ['last'] },
			])

			return (
				<Grid
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					columnGroups={{ value: groups, onValueChange: setGroups }}
					columnManager={{ toolbar: true, defaultOpen: true }}
				/>
			)
		}

		renderUI(<ColoredHarness />)

		// Open the second group's color picker; blue (used by the first group) is
		// offered disabled, while a free color stays selectable.
		fireEvent.click(screen.getByRole('button', { name: 'Color for Org' }))

		expect(screen.getByRole('menuitem', { name: 'Blue' }).getAttribute('aria-disabled')).toBe(
			'true',
		)

		expect(screen.getByRole('menuitem', { name: 'Red' }).getAttribute('aria-disabled')).not.toBe(
			'true',
		)
	})

	it('offers the color menu None for a colored group', () => {
		const colored: GridColumnGroup[] = [
			{ id: 'contact', title: 'Contact', color: 'blue', columns: ['first', 'last'] },
		]

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				columnGroups={colored}
				columnManager={{ defaultOpen: true }}
			/>,
		)

		// The name starts with the visible color (WCAG 2.5.3).
		fireEvent.click(screen.getByRole('button', { name: 'Blue color for Contact' }))

		expect(screen.getByRole('menuitem', { name: 'None' })).toBeInTheDocument()
	})
})

describe('groupManagerAnnouncements', () => {
	const groups: GridColumnGroup[] = [
		{ id: 'g1', title: 'Contact', columns: ['email'] },
		{ id: 'g2', title: 'Money', columns: [] },
	]

	const columnsById = new Map([
		['name', { id: 'name', title: 'Name' }],
		['email', { id: 'email', title: 'Email' }],
	])

	const zoneMap: ZoneMap = { g1: ['email'], g2: [], [UNGROUPED]: ['name'] }

	const announcements = groupManagerAnnouncements(intlEn, groups, columnsById, zoneMap)

	const at = (id: string) => ({ id }) as Active & Over

	it('names a column and the zone it lands in, never an id', () => {
		expect(announcements.onDragStart({ active: at('name') })).toBe('Picked up Name column.')

		expect(announcements.onDragOver({ active: at('name'), over: at('email') })).toBe(
			'Name column is over Contact group.',
		)

		expect(announcements.onDragEnd({ active: at('name'), over: at(zoneDropId('g2')) })).toBe(
			'Dropped Name column in Money group.',
		)

		expect(announcements.onDragEnd({ active: at('email'), over: at(zoneDropId(UNGROUPED)) })).toBe(
			'Dropped Email column in Ungrouped.',
		)
	})

	it('falls back to the id for an unknown column or group', () => {
		expect(announcements.onDragStart({ active: at('ghost') })).toBe('Picked up ghost column.')

		expect(announcements.onDragStart({ active: at(`${GROUP_PREFIX}gone`) })).toBe(
			'Picked up gone group.',
		)
	})

	it('names the editor for a column over a droppable in no zone', () => {
		expect(announcements.onDragOver({ active: at('name'), over: at('ghost') })).toBe(
			'Name column is over the editor.',
		)
	})

	it('says nothing over no droppable, and a drop there returns the column', () => {
		expect(announcements.onDragOver({ active: at('name'), over: null })).toBeUndefined()

		expect(announcements.onDragEnd({ active: at('name'), over: null })).toBe(
			'Dropped Name column where it started.',
		)
	})

	it('names a group and the position it lands at', () => {
		expect(
			announcements.onDragOver({ active: at(`${GROUP_PREFIX}g1`), over: at(`${GROUP_PREFIX}g2`) }),
		).toBe('Contact group is over position 2 of 2.')

		expect(announcements.onDragCancel({ active: at(`${GROUP_PREFIX}g1`), over: null })).toBe(
			'Returned Contact group to where it started.',
		)
	})
})

describe('GridManagerGrip', () => {
	it('drops the redundant role of dnd-kit from its native button', () => {
		renderUI(
			<GridManagerGrip
				label="Reorder Name"
				sortable={{
					setActivatorNodeRef: () => {},
					attributes: {
						role: 'button',
						tabIndex: 0,
						'aria-disabled': false,
						'aria-pressed': undefined,
						'aria-roledescription': 'sortable',
						'aria-describedby': 'hint',
					},
					listeners: undefined,
					dragging: false,
				}}
			/>,
		)

		const grip = screen.getByRole('button', { name: 'Reorder Name' })

		expect(grip).not.toHaveAttribute('role')

		expect(grip).toHaveAttribute('aria-describedby', 'hint')
	})
})

describe('GridGroupManager under a lock', () => {
	it('cancels the drop of a drag that a lock overtakes', async () => {
		const onGroupsChange = vi.fn()

		const onOrderChange = vi.fn()

		const manager = (locked: boolean) => (
			<ControlScope locked={locked}>
				<GridGroupManager
					groups={[{ id: 'one', title: 'One', columns: ['first'] }]}
					onGroupsChange={onGroupsChange}
					columns={[
						{ id: 'first', title: 'First' },
						{ id: 'last', title: 'Last' },
					]}
					matches={() => true}
					hidden={new Set()}
					onToggle={vi.fn()}
					order={['first', 'last']}
					onOrderChange={onOrderChange}
					reorderable
				/>
			</ControlScope>
		)

		const { rerender } = renderUI(manager(false))

		const grip = screen.getByRole('button', { name: 'Move Last' })

		// Space lifts the column through the keyboard sensor of dnd-kit.
		await lift(grip)

		// A lock, such as a Form that submits, arrives during the drag.
		rerender(manager(true))

		// Space drops the column. Under the lock, the drop is a cancel.
		await act(async () => {
			fireEvent.keyDown(grip, { code: 'Space', key: ' ' })
		})

		expect(onOrderChange).not.toHaveBeenCalled()

		expect(onGroupsChange).not.toHaveBeenCalled()
	})
})

describe('the pin control of a GridGroupManager row', () => {
	const renderManager = (onPinChange?: () => void, reorderable = true) =>
		renderUI(
			<GridGroupManager
				groups={[{ id: 'one', title: 'One', columns: ['first'] }]}
				onGroupsChange={vi.fn()}
				columns={[
					{ id: 'first', title: 'First' },
					{ id: 'last', title: 'Last' },
				]}
				matches={() => true}
				hidden={new Set()}
				onToggle={vi.fn()}
				onPinChange={onPinChange}
				order={['first', 'last']}
				onOrderChange={vi.fn()}
				reorderable={reorderable}
			/>,
		)

	it.each([
		['First', 'left', 'first'],
		['Last', 'right', 'last'],
	])('pins %s to the %s', (title, side, id) => {
		const onPinChange = vi.fn()

		renderManager(onPinChange)

		fireEvent.click(screen.getByRole('button', { name: `Pin ${title}` }))

		fireEvent.click(screen.getByRole('menuitem', { name: `Pin ${side}` }))

		expect(onPinChange).toHaveBeenCalledWith(id, side)
	})

	// With no grip, the two menus of a row stand side by side, so each has its own icon.
	it('gives the move menu and the pin menu different icons in an editor with no grips', () => {
		renderManager(vi.fn(), false)

		const icon = (name: string) => screen.getByRole('button', { name }).querySelector('svg')

		expect(icon('Move First')).toHaveClass('lucide-arrow-up-down')

		expect(icon('Pin First')).toHaveClass('lucide-ellipsis-vertical')
	})

	it('renders no pin control without a pin handler', () => {
		renderManager()

		expect(screen.queryByRole('button', { name: 'Pin First' })).toBeNull()
	})
})
