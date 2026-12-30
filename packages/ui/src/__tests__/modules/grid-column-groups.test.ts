// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import {
	buildGroupSpans,
	collapsedHiddenIds,
	groupByColumn,
	groupedColumnOrder,
	settleColumnReorder,
	settleGroupedReorder,
} from '../../modules/grid/engine/grid-group/compute'
import type { GridColumnGroup } from '../../modules/grid/grid-group-types'
import { test } from '../helpers/property'

const noPin = () => undefined

describe('groupedColumnOrder', () => {
	const groups: GridColumnGroup[] = [{ id: 'g', title: 'Group', columns: ['b', 'd'] }]

	// Every id is a manager-controlled (orderable) data column present in the order.
	const orderable = (order: (string | number)[]) => (id: string | number) => order.includes(id)

	it('leads with the group’s members, then the ungrouped columns in order', () => {
		const order = ['a', 'b', 'c', 'd', 'e']

		expect(groupedColumnOrder(order, groups, orderable(order))).toEqual(['b', 'd', 'a', 'c', 'e'])
	})

	it('orders group blocks by the groups array, then each group’s column order', () => {
		const order = ['a', 'b', 'c', 'd']

		const g: GridColumnGroup[] = [
			{ id: 'g1', columns: ['d', 'b'] },
			{ id: 'g2', columns: ['a'] },
		]

		expect(groupedColumnOrder(order, g, orderable(order))).toEqual(['d', 'b', 'a', 'c'])
	})

	it('holds non-orderable (selection/actions/frozen) columns in place', () => {
		const order = ['sel', 'a', 'b', 'c', 'd', 'act']

		// Only the data columns a–d are orderable; sel/act keep their slots.
		const isData = (id: string | number) => id !== 'sel' && id !== 'act'

		expect(groupedColumnOrder(order, groups, isData)).toEqual(['sel', 'b', 'd', 'a', 'c', 'act'])
	})

	it('is idempotent on an already-grouped order', () => {
		const order = ['a', 'b', 'c', 'd', 'e']

		const once = groupedColumnOrder(order, groups, orderable(order))

		expect(groupedColumnOrder(once, groups, orderable(once))).toEqual(once)
	})

	it('ignores group members absent from the order', () => {
		const order = ['a', 'b', 'c']

		expect(groupedColumnOrder(order, groups, orderable(order))).toEqual(['b', 'a', 'c'])
	})

	it('returns the order untouched with no groups', () => {
		const order = ['a', 'b', 'c']

		expect(groupedColumnOrder(order, [], () => true)).toBe(order)
	})
})

describe('settleGroupedReorder', () => {
	const groups: GridColumnGroup[] = [
		{ id: 'g1', columns: ['a1', 'a2'] },
		{ id: 'g2', columns: ['b1', 'b2'] },
	]

	const order = ['a1', 'a2', 'b1', 'b2', 'u1', 'u2']

	/** The order that the grid shows after the drag of `moved` from `order` to `next`. */
	const shown = (moved: string, next: string[], from = order, start = groups) => {
		const settled = settleGroupedReorder(from, start, from, next, moved)

		return groupedColumnOrder(settled.order, settled.groups, () => true)
	}

	it('reorders the members of a group when a column lands beside its own group', () => {
		const settled = settleGroupedReorder(
			order,
			groups,
			order,
			['a2', 'a1', 'b1', 'b2', 'u1', 'u2'],
			'a2',
		)

		expect(settled.groups[0]?.columns).toEqual(['a2', 'a1'])

		expect(settled.groups[1]).toBe(groups[1])

		// The last member of a group lands at its front.
		expect(shown('b2', ['a1', 'a2', 'b2', 'b1', 'u1', 'u2'])).toEqual([
			'a1',
			'a2',
			'b2',
			'b1',
			'u1',
			'u2',
		])
	})

	it('moves the group block after the group that a forward drag lands in', () => {
		const settled = settleGroupedReorder(
			order,
			groups,
			order,
			['a2', 'b1', 'a1', 'b2', 'u1', 'u2'],
			'a1',
		)

		expect(settled.groups.map((group) => group.id)).toEqual(['g2', 'g1'])

		expect(shown('a1', ['a2', 'b1', 'b2', 'a1', 'u1', 'u2'])).toEqual([
			'b1',
			'b2',
			'a1',
			'a2',
			'u1',
			'u2',
		])
	})

	it('moves the group block before the group that a back drag lands in', () => {
		expect(shown('b2', ['a1', 'b2', 'a2', 'b1', 'u1', 'u2'])).toEqual([
			'b1',
			'b2',
			'a1',
			'a2',
			'u1',
			'u2',
		])
	})

	it('moves a block that lands among the ungrouped columns to the last place of the groups', () => {
		expect(shown('a1', ['a2', 'b1', 'b2', 'u1', 'a1', 'u2'])).toEqual([
			'b1',
			'b2',
			'a1',
			'a2',
			'u1',
			'u2',
		])
	})

	it('reorders an ungrouped column among the ungrouped columns only', () => {
		const settled = settleGroupedReorder(
			order,
			groups,
			order,
			['a1', 'a2', 'b1', 'b2', 'u2', 'u1'],
			'u2',
		)

		expect(settled.groups).toBe(groups)

		expect(groupedColumnOrder(settled.order, groups, () => true)).toEqual([
			'a1',
			'a2',
			'b1',
			'b2',
			'u2',
			'u1',
		])

		// A drop in front of a group takes the first ungrouped slot.
		expect(shown('u2', ['a1', 'u2', 'a2', 'b1', 'b2', 'u1'])).toEqual([
			'a1',
			'a2',
			'b1',
			'b2',
			'u2',
			'u1',
		])
	})

	// An exchange of two neighbors is also a drag forward of `a2`, which would move
	// its group after the empty group.
	it('keeps the groups when an ungrouped column moves back over a member', () => {
		const start: GridColumnGroup[] = [
			{ id: 'g1', columns: ['a1', 'a2'] },
			{ id: 'g2', columns: [] },
		]

		const from = ['a1', 'a2', 'u1', 'u2']

		const settled = settleGroupedReorder(from, start, from, ['a1', 'u1', 'a2', 'u2'], 'u1')

		expect(settled.groups.map((group) => group.id)).toEqual(['g1', 'g2'])
	})

	it('holds a member that the drag cannot reach in its slot', () => {
		// `a2` is hidden, so the drag holds only `a1` and `a3`.
		const hidden: GridColumnGroup[] = [{ id: 'g1', columns: ['a1', 'a2', 'a3'] }]

		const settled = settleGroupedReorder(
			['a1', 'a2', 'a3'],
			hidden,
			['a1', 'a3'],
			['a3', 'a1'],
			'a3',
		)

		expect(settled.groups[0]?.columns).toEqual(['a3', 'a2', 'a1'])
	})

	it('changes nothing for an order that the drag left as it was', () => {
		expect(settleGroupedReorder(order, groups, order, [...order], 'a1')).toEqual({ groups, order })
	})
})

describe('settleColumnReorder', () => {
	const all = () => true

	it('splices the moved ids into their slots and holds every other id', () => {
		const groups: GridColumnGroup[] = []

		const next = settleColumnReorder(
			['sel', 'a', 'b', 'c'],
			groups,
			['c', 'a'],
			'c',
			(id) => id !== 'sel',
		)

		expect(next.order).toEqual(['sel', 'c', 'b', 'a'])

		expect(next.groups).toBe(groups)
	})

	it('writes a drag inside a group into the group, and keeps the grouped order', () => {
		const groups: GridColumnGroup[] = [{ id: 'g', columns: ['a', 'b'] }]

		const next = settleColumnReorder(['a', 'b', 'u'], groups, ['b', 'a', 'u'], 'b', all)

		expect(next.groups[0]?.columns).toEqual(['b', 'a'])

		expect(next.order).toEqual(['b', 'a', 'u'])
	})

	it('gives the same groups when the drag changes no group', () => {
		const groups: GridColumnGroup[] = [{ id: 'g', columns: ['a'] }]

		const next = settleColumnReorder(['a', 'u1', 'u2'], groups, ['a', 'u2', 'u1'], 'u2', all)

		expect(next.groups).toBe(groups)

		expect(next.order).toEqual(['a', 'u2', 'u1'])
	})
})

describe('groupByColumn', () => {
	it('binds a column shared by two groups to the first', () => {
		const groups: GridColumnGroup[] = [
			{ id: 'g1', columns: ['a', 'b'] },
			{ id: 'g2', columns: ['b', 'c'] },
		]

		const map = groupByColumn(groups)

		expect(map.get('b')?.id).toBe('g1')

		expect(map.get('c')?.id).toBe('g2')
	})
})

describe('collapsedHiddenIds', () => {
	const groups: GridColumnGroup[] = [
		{ id: 'g', columns: ['a', 'b', 'c'], collapsible: true },
		{ id: 'h', columns: ['d', 'e'], collapsible: true },
	]

	it('hides every member but the first anchor of a collapsed group', () => {
		expect(collapsedHiddenIds(groups, new Set(['g']))).toEqual(new Set(['b', 'c']))
	})

	it('leaves expanded groups fully visible', () => {
		expect(collapsedHiddenIds(groups, new Set())).toEqual(new Set())
	})

	it('accumulates hidden ids across several collapsed groups', () => {
		expect(collapsedHiddenIds(groups, new Set(['g', 'h']))).toEqual(new Set(['b', 'c', 'e']))
	})

	it('keeps the first member that shows as the anchor', () => {
		const shows = (id: string | number) => id !== 'a'

		expect(collapsedHiddenIds(groups, new Set(['g']), shows)).toEqual(new Set(['c']))
	})

	it('hides no member that does not show', () => {
		const shows = (id: string | number) => id !== 'b'

		expect(collapsedHiddenIds(groups, new Set(['g']), shows)).toEqual(new Set(['c']))
	})

	// A band that is not collapsible has no expand toggle, so a collapse would
	// hide its members with no way back.
	it('hides nothing for a group that is not collapsible', () => {
		const fixed: GridColumnGroup[] = [{ id: 'g', columns: ['a', 'b', 'c'], defaultCollapsed: true }]

		expect(collapsedHiddenIds(fixed, new Set(['g']))).toEqual(new Set())
	})

	// The earlier group owns a shared column, so the later group anchors on its
	// first own member and leaves the shared column in the earlier band.
	it('anchors on the first member that the group owns', () => {
		const shared: GridColumnGroup[] = [
			{ id: 'a', columns: ['x', 'y'] },
			{ id: 'b', columns: ['x', 'z', 'w'], collapsible: true },
		]

		expect(collapsedHiddenIds(shared, new Set(['b']))).toEqual(new Set(['w']))
	})

	it('does not hide a shared column that an earlier group owns', () => {
		const shared: GridColumnGroup[] = [
			{ id: 'a', columns: ['x', 'y'] },
			{ id: 'b', columns: ['z', 'x', 'w'], collapsible: true },
		]

		expect(collapsedHiddenIds(shared, new Set(['b']))).toEqual(new Set(['w']))
	})
})

describe('buildGroupSpans', () => {
	const groups: GridColumnGroup[] = [{ id: 'g', title: 'Group', columns: ['b', 'c'] }]

	const columnToGroup = groupByColumn(groups)

	it('bands a contiguous run and fills ungrouped columns singly', () => {
		const spans = buildGroupSpans(['a', 'b', 'c', 'd'], columnToGroup, noPin)

		expect(spans).toEqual([
			{ kind: 'plain', colSpan: 1, leadColumnId: 'a' },
			{ kind: 'group', group: groups[0], colSpan: 2, leadColumnId: 'b' },
			{ kind: 'plain', colSpan: 1, leadColumnId: 'd' },
		])
	})

	it('splits a group when a member is not contiguous', () => {
		const spans = buildGroupSpans(['b', 'x', 'c'], columnToGroup, noPin)

		expect(spans.map((s) => s.kind)).toEqual(['group', 'plain', 'group'])

		expect(spans[0]).toMatchObject({ colSpan: 1, leadColumnId: 'b' })

		expect(spans[2]).toMatchObject({ colSpan: 1, leadColumnId: 'c' })
	})

	it('keeps a pinned member out of the band as a plain filler', () => {
		const pinLeft = (id: string | number) => (id === 'b' ? ('left' as const) : undefined)

		const spans = buildGroupSpans(['b', 'c'], columnToGroup, pinLeft)

		expect(spans[0]).toEqual({ kind: 'plain', colSpan: 1, leadColumnId: 'b' })

		expect(spans[1]).toMatchObject({ kind: 'group', colSpan: 1, leadColumnId: 'c' })
	})
})

// The tables above hold the documented examples. The properties below read the
// same four functions over generated groups, so a band that tiles wrongly
// shrinks to the smallest column set that shows it.

/** The column ids every generator draws from, so overlap and absence are common. */
const POOL: (string | number)[] = ['a', 'b', 'c', 'd', 'e', 'f']

const columnIds = () => fc.shuffledSubarray(POOL, { minLength: 1 })

/** Groups over the pool. Two groups can claim one column, which is the case that parts them. */
const groupList = () =>
	fc
		.array(fc.shuffledSubarray(POOL, { minLength: 1, maxLength: 4 }), { maxLength: 3 })
		.map((sets) => sets.map((columns, index) => ({ id: `g${index}`, title: `G${index}`, columns })))

/** A pin predicate over a generated subset; the side never changes the logic, only its presence. */
const pinning = () =>
	fc.shuffledSubarray(POOL, { minLength: 0, maxLength: 3 }).map((ids) => {
		const pinned = new Set(ids)

		return (id: string | number) => (pinned.has(id) ? ('left' as const) : undefined)
	})

describe('buildGroupSpans · properties', () => {
	test.prop([columnIds(), groupList(), pinning()])(
		'tiles the columns in order, leaving no gap and no overlap',
		(visible, groups, pinnedSide) => {
			const spans = buildGroupSpans(visible, groupByColumn(groups), pinnedSide)

			let offset = 0

			for (const span of spans) {
				expect(span.leadColumnId).toBe(visible[offset])

				expect(span.colSpan).toBeGreaterThanOrEqual(1)

				offset += span.colSpan
			}

			expect(offset).toBe(visible.length)
		},
	)

	test.prop([columnIds(), groupList(), pinning()])(
		'covers a single column with each plain filler',
		(visible, groups, pinnedSide) => {
			for (const span of buildGroupSpans(visible, groupByColumn(groups), pinnedSide)) {
				if (span.kind === 'plain') expect(span.colSpan).toBe(1)
			}
		},
	)

	test.prop([columnIds(), groupList(), pinning()])(
		'bands only unpinned columns of the band’s own group',
		(visible, groups, pinnedSide) => {
			const columnToGroup = groupByColumn(groups)

			let offset = 0

			for (const span of buildGroupSpans(visible, columnToGroup, pinnedSide)) {
				if (span.kind === 'group') {
					for (let step = 0; step < span.colSpan; step++) {
						const id = visible[offset + step] as string | number

						expect(pinnedSide(id)).toBeUndefined()

						expect(columnToGroup.get(id)?.id).toBe(span.group.id)
					}
				}

				offset += span.colSpan
			}
		},
	)

	// A run is maximal, so two neighbors never carry one group between them.
	test.prop([columnIds(), groupList(), pinning()])(
		'never splits one group across two neighboring bands',
		(visible, groups, pinnedSide) => {
			const spans = buildGroupSpans(visible, groupByColumn(groups), pinnedSide)

			for (let at = 0; at + 1 < spans.length; at++) {
				const before = spans[at]

				const after = spans[at + 1]

				if (before?.kind === 'group' && after?.kind === 'group') {
					expect(before.group.id).not.toBe(after.group.id)
				}
			}
		},
	)

	test.prop([columnIds(), groupList(), pinning()])(
		'leaves a pinned column out of every band',
		(visible, groups, pinnedSide) => {
			let offset = 0

			for (const span of buildGroupSpans(visible, groupByColumn(groups), pinnedSide)) {
				if (span.kind === 'plain' && pinnedSide(visible[offset] as string | number)) {
					expect(span.colSpan).toBe(1)
				}

				if (span.kind === 'group') {
					for (let step = 0; step < span.colSpan; step++) {
						expect(pinnedSide(visible[offset + step] as string | number)).toBeUndefined()
					}
				}

				offset += span.colSpan
			}
		},
	)
})

describe('groupedColumnOrder · properties', () => {
	/** An order, its groups, and the orderable subset the manager controls. */
	const layout = () =>
		columnIds().chain((order) =>
			fc.record({
				order: fc.constant(order),
				groups: groupList(),
				orderable: fc
					.shuffledSubarray(order, { minLength: 0 })
					.map((ids) => new Set<string | number>(ids)),
			}),
		)

	test.prop([layout()])('keeps every column, once', ({ order, groups, orderable }) => {
		const next = groupedColumnOrder(order, groups, (id) => orderable.has(id))

		expect([...next].sort()).toEqual([...order].sort())
	})

	test.prop([layout()])(
		'holds each unorderable column in its slot',
		({ order, groups, orderable }) => {
			const next = groupedColumnOrder(order, groups, (id) => orderable.has(id))

			order.forEach((id, index) => {
				if (!orderable.has(id)) expect(next[index]).toBe(id)
			})
		},
	)

	// The engine takes this every render, so a second pass must change nothing.
	test.prop([layout()])('maps a grouped order to itself', ({ order, groups, orderable }) => {
		const isOrderable = (id: string | number) => orderable.has(id)

		const once = groupedColumnOrder(order, groups, isOrderable)

		expect(groupedColumnOrder(once, groups, isOrderable)).toEqual(once)
	})

	test.prop([layout()])('leads with the grouped columns', ({ order, groups, orderable }) => {
		const next = groupedColumnOrder(order, groups, (id) => orderable.has(id))

		const claimed = new Set(
			groups.flatMap((group) => group.columns).filter((id) => orderable.has(id)),
		)

		const slots = next.filter((id) => orderable.has(id))

		const grouped = slots.filter((id) => claimed.has(id))

		expect(slots.slice(0, grouped.length)).toEqual(grouped)
	})
})

describe('groupByColumn · properties', () => {
	test.prop([groupList()])('binds a shared column to the first group that claims it', (groups) => {
		const map = groupByColumn(groups)

		for (const [id, group] of map) {
			expect(group.id).toBe(groups.find((candidate) => candidate.columns.includes(id))?.id)
		}
	})
})

describe('collapsedHiddenIds · properties', () => {
	const collapsedIds = () => fc.shuffledSubarray(['g0', 'g1', 'g2'], { minLength: 0 })

	/** Groups over the pool, each with or without the collapse affordance. */
	const foldableGroupList = () =>
		fc
			.tuple(groupList(), fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }))
			.map(([groups, flags]) =>
				groups.map((group, index) => ({ ...group, collapsible: flags[index] })),
			)

	// Each column has one owner. A collapse hides each owned member but the
	// first, and does not touch a column that another group owns.
	test.prop([foldableGroupList(), collapsedIds()])(
		'hides every owned member but the anchor of a collapsed group',
		(groups, ids) => {
			const collapsed = new Set<string | number>(ids)

			const hidden = collapsedHiddenIds(groups, collapsed)

			const owner = groupByColumn(groups)

			for (const [id, group] of owner) {
				const owned = group.columns.filter((member) => owner.get(member) === group)

				const hides = !!group.collapsible && collapsed.has(group.id) && owned.indexOf(id) > 0

				expect(hidden.has(id)).toBe(hides)
			}
		},
	)

	test.prop([foldableGroupList(), collapsedIds()])(
		'hides only the members of a collapsed collapsible group',
		(groups, ids) => {
			const collapsed = new Set<string | number>(ids)

			const members = new Set(
				groups
					.filter((group) => group.collapsible && collapsed.has(group.id))
					.flatMap((group) => group.columns),
			)

			for (const id of collapsedHiddenIds(groups, collapsed)) expect(members.has(id)).toBe(true)
		},
	)

	test.prop([foldableGroupList()])('hides nothing while every group is expanded', (groups) => {
		expect(collapsedHiddenIds(groups, new Set())).toEqual(new Set())
	})
})
