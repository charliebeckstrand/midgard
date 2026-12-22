'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PaletteColor } from '../../core/recipe/colors'
import { useControllableBinding } from '../../hooks/use-controllable'
import { useStableEvent } from '../../hooks/use-stable-event'
import { returnFocus, returnPath } from '../../primitives/focus/focus-return'
import { useIntl } from '../../primitives/intl/context'
import { groupValueLabel } from './engine/grid-column/label'
import { arrayBinding } from './engine/grid-group/resolve'
import { applyRowKeyOrder, buildRowManagerGroups } from './engine/grid-group/row-manager'
import type { GridGroup, GroupExpansion } from './engine/grid-group/tree'
import { ALL_GROUPS_CLOSED, ALL_GROUPS_OPEN } from './engine/grid-group/tree'
import type { GridMenuResolution } from './engine/grid-menu-targeting'
import { gridMessages } from './engine/grid-messages'
import { applyColumnReorder } from './engine/grid-reorder-compute'
import { rowGroupMenuItems } from './grid-context-menu-utilities'
import type { GridGroupByOptions } from './grid-data-types'
import type {
	GridRowGroup,
	GridRowGroupPresentation,
	GridRowGroups,
	GridRowManagerGroup,
} from './grid-row-group-types'

/** Stable empty overlay; read-only, replaced wholesale on change. @internal */
const EMPTY_OVERLAY: GridRowGroup[] = []

/** Options for {@link useGridRowManager}. @internal */
type GridRowManagerOptions = {
	/** The `groupBy.rowGroups` binding, or `undefined` when unset. */
	config: GridRowGroups | undefined
	/** The current groups in their natural order: no overlay applied. */
	naturalGroups: GridRowManagerGroup[]
}

/**
 * Resolves the {@link GridRowGroups} overlay into what the grid runs on:
 *
 * - the body {@link GridRowGroupPresentation}: a color lookup and the manual
 *   group order;
 * - the display-ordered {@link GridRowManagerGroup} list the manager renders;
 * - the recolor / reorder handlers that commit a *complete* snapshot back
 *   through the binding: an entry per current group, and the entries of the
 *   groups that a filter keeps out of the view, each in its own slot.
 *
 * The snapshot is always complete in keys, so the manual group order can apply
 * without a partial overlay shuffling groups on a mere recolor. The body applies
 * that order only while it still covers every group, and `groupOrder` goes
 * `null` otherwise. A group that appears after the overlay was captured
 * therefore drops the manual order, and every group shows in its natural order.
 * The colors of the overlay still apply. The next recolor or reorder commits a
 * complete snapshot in the order that the manager then shows.
 *
 * @internal
 */
export function useGridRowManager({ config, naturalGroups }: GridRowManagerOptions) {
	const [overlay, setOverlay] = useControllableBinding(arrayBinding(config), EMPTY_OVERLAY)

	const overlayByKey = useMemo(
		() => new Map(overlay.map((group) => [String(group.key), group])),
		[overlay],
	)

	// The overlay's group order, kept only where it still names a current group;
	// `complete` when it covers every one, the gate for applying the manual order.
	const naturalKeys = useMemo(() => naturalGroups.map((group) => group.key), [naturalGroups])

	const complete = useMemo(() => {
		const overlaid = new Set(overlay.map((group) => String(group.key)))

		return naturalKeys.length > 0 && naturalKeys.every((key) => overlaid.has(String(key)))
	}, [overlay, naturalKeys])

	const groupOrder = useMemo(
		() => (complete ? overlay.map((group) => group.key) : null),
		[complete, overlay],
	)

	const presentation = useMemo<GridRowGroupPresentation>(
		() => ({
			color: (key) => overlayByKey.get(String(key))?.color,
			groupOrder,
		}),
		[overlayByKey, groupOrder],
	)

	// The manager's rows: the natural groups reordered to the overlay's group order
	// (when it applies), each carrying its overlay color. Leaves keep their order.
	const managerGroups = useMemo<GridRowManagerGroup[]>(() => {
		const ordered = applyRowKeyOrder(naturalGroups, groupOrder ?? undefined, (group) => group.key)

		return ordered.map((group) => ({ ...group, color: overlayByKey.get(String(group.key))?.color }))
	}, [naturalGroups, groupOrder, overlayByKey])

	// Every edit commits a complete snapshot: an entry per group in `groups`
	// order, each preserving its color unless `override` changes it. A group that
	// a filter keeps out of the view keeps its overlay entry and its slot, as a
	// hidden column keeps its slot in a reorder.
	const commitFrom = useCallback(
		(groups: GridRowManagerGroup[], override?: { key: string | number; color?: PaletteColor }) => {
			const shown = new Map(
				groups.map((group): [string, GridRowGroup] => {
					const target = override != null && String(override.key) === String(group.key)

					const color = target ? override.color : group.color

					return [String(group.key), color ? { key: group.key, color } : { key: group.key }]
				}),
			)

			const order = [
				...overlay.map((group) => group.key),
				...groups.map((group) => group.key).filter((key) => !overlayByKey.has(String(key))),
			]

			const next = applyColumnReorder(
				order,
				groups.map((group) => group.key),
				(key) => shown.has(String(key)),
			).flatMap((key) => shown.get(String(key)) ?? overlayByKey.get(String(key)) ?? [])

			setOverlay(next)
		},
		[setOverlay, overlay, overlayByKey],
	)

	// The group menu can stay open while the groups change, so the recolor reads
	// the groups of the time that it runs.
	const recolor = useStableEvent((key: string | number, color: PaletteColor | undefined) =>
		commitFrom(managerGroups, { key, color }),
	)

	const reorderGroups = useCallback(
		(orderedKeys: (string | number)[]) =>
			commitFrom(applyRowKeyOrder(managerGroups, orderedKeys, (group) => group.key)),
		[commitFrom, managerGroups],
	)

	return { managerGroups, presentation, recolor, reorderGroups }
}

/** The row-manager wiring {@link useGridRowManagerRegion} hands {@link GridData}. @internal */
export type GridRowManagerRegionResult = {
	/** Body presentation (color + order), or `null` off client grouping. */
	presentation: GridRowGroupPresentation | null
	/** Display-ordered groups the dialog renders. */
	managerGroups: GridRowManagerGroup[]
	recolor: (key: string | number, color: PaletteColor | undefined) => void
	reorderGroups: (orderedKeys: (string | number)[]) => void
	/** The group-header menu resolver, keyed by a group's stringified value. */
	rowGroupMenu: (key: string, header: HTMLElement) => GridMenuResolution | null
	/** Whether the "Manage rows" dialog is reachable (mount it when true). */
	reachable: boolean
	open: boolean
	setOpen: (open: boolean) => void
}

/** Options for {@link useGridRowManagerRegion}. @internal */
type GridRowManagerRegionOptions<T> = {
	groupByConfig: GridGroupByOptions<T> | undefined
	/** Whether client grouping is active: the row manager runs under it alone. */
	groupingActive: boolean
	/** The groups, or `null` when ungrouped. */
	groups: GridGroup<T>[] | null
	/** Opens or closes a group, by its id. */
	toggleGroup: (id: string) => void
	/** Whether the header context menu is live: the manager's only entry point. */
	contextMenuActive: boolean
	/** Commits a client expansion change (backs Expand all / Collapse all). */
	setGroupExpanded: (next: GroupExpansion) => void
}

/**
 * The full row-manager wiring for {@link GridData}. It resolves the overlay
 * (see {@link useGridRowManager}), and owns the dialog's open state. It builds
 * the group-header menu resolver, keyed by the group's stringified value. That
 * resolver opens the manager, and drives the per-group / all-group expand
 * toggles and the clear-color shortcut. Returns `null`-safe values off client grouping so the
 * grid stands the whole feature down. Split out of {@link GridData} to keep its
 * body within the cognitive-complexity budget.
 *
 * @internal
 */
export function useGridRowManagerRegion<T>({
	groupByConfig,
	groupingActive,
	groups,
	toggleGroup,
	contextMenuActive,
	setGroupExpanded,
}: GridRowManagerRegionOptions<T>): GridRowManagerRegionResult {
	const enabled = groupingActive && (groupByConfig?.rowManager ?? true)

	const naturalGroups = useMemo(() => buildRowManagerGroups(groups), [groups])

	const manager = useGridRowManager({ config: groupByConfig?.rowGroups, naturalGroups })

	const [open, setOpen] = useState(false)

	// The control that takes focus back when the dialog closes: the toggle of the
	// header whose menu opened it. The menu item that opened the dialog is gone
	// by then. The header is gone too when a move takes it out of the window, so
	// the focus then goes into the nearest ancestor that is still in the page.
	const returnRef = useRef<{ toggle: HTMLElement; path: Element[] } | null>(null)

	const openFrom = useStableEvent((header: HTMLElement) => {
		const toggle = header.querySelector<HTMLElement>('button')

		returnRef.current = toggle && { toggle, path: returnPath(toggle) }

		setOpen(true)
	})

	useEffect(() => {
		const target = returnRef.current

		if (open || !target) return

		returnRef.current = null

		returnFocus(target.toggle, target.path)
	}, [open])

	// Reached only through the group-header menu, so it needs the context menu live.
	const reachable = enabled && contextMenuActive

	// Group lookup (by text key) for the menu's per-group expand toggle.
	const groupByKey = useMemo(
		() => new Map((groups ?? []).map((group) => [group.key, group])),
		[groups],
	)

	const { color } = manager.presentation

	const { recolor } = manager

	const intl = useIntl()

	const rowGroupMenu = useCallback(
		(key: string, header: HTMLElement): GridMenuResolution | null => {
			if (!reachable) return null

			const group = groupByKey.get(key)

			const items = rowGroupMenuItems({
				intl,
				expanded: group?.expanded ?? false,
				color: color(key),
				manageLabel: intl.formatMessage(gridMessages.manageRows),
				onManage: () => openFrom(header),
				onToggle: () => {
					if (group) toggleGroup(group.id)
				},
				onExpandAll: () => setGroupExpanded(ALL_GROUPS_OPEN),
				onCollapseAll: () => setGroupExpanded(ALL_GROUPS_CLOSED),
				onClearColor: () => recolor(key, undefined),
			})

			const name = intl.formatMessage(gridMessages.groupMenu, {
				group: groupValueLabel(group ? group.value : key),
			})

			return { items, name }
		},
		[reachable, groupByKey, color, recolor, toggleGroup, setGroupExpanded, openFrom, intl],
	)

	return {
		/** Body presentation (color + order), or `null` off client grouping. */
		presentation: groupingActive ? manager.presentation : null,
		/** Display-ordered groups the dialog renders. */
		managerGroups: manager.managerGroups,
		recolor: manager.recolor,
		reorderGroups: manager.reorderGroups,
		/** The group-header menu resolver, keyed by a group's text key, with its header row. */
		rowGroupMenu,
		/** Whether the "Manage rows" dialog is reachable (mount it when true). */
		reachable,
		open,
		setOpen,
	}
}
