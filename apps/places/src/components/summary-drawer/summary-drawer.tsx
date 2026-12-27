'use client'

import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useHeldOnClose } from 'ui/hooks'
import type { MapRecord } from '../../types'
import { countryLabel } from '../../utilities/country-labels'
import type { PlacePanelStep } from '../../utilities/places-url'
import type { PlaceTrailStep } from '../place-trail'
import { TrailDrawer } from '../trail-drawer'

/**
 * The list the drawer shows, and the name of the group's own step over it.
 *
 * A picked group of two or more that is a part of its region (a summary dot
 * that merged some of the region's records) is a step of its own under the
 * region, so the drawer lists what the reader picked, and the region crumb is
 * one step back to the rest. Every other pick lists the region, and has no
 * group step. A record the map placed in no region has no region list, so the
 * group it was picked from stands in.
 */
export function drawerList<T extends MapRecord>(
	group: readonly T[],
	regionPlaces: readonly T[],
	widened: boolean,
	nameGroup: (group: readonly T[]) => string,
): { list: readonly T[]; group: string | null } {
	const region = regionPlaces.length > 0 ? regionPlaces : group

	if (widened || group.length < 2) return { list: region, group: null }

	const ids = new Set(region.map((item) => item.id))

	const isPart = region.length !== group.length || group.some((item) => !ids.has(item.id))

	return isPart ? { list: group, group: nameGroup(group) } : { list: region, group: null }
}

/**
 * The record the drawer shows, or `null` on a list.
 *
 * The opened record is read back through the live list, so an edit shows in the
 * open panel rather than at the next pick, and an id that the list does not hold
 * falls back to the list. A lone dot opens on its record until the reader widens
 * the list, because a lone dot has no group to list.
 */
export function drawerItem<T extends MapRecord>(
	group: readonly T[],
	list: readonly T[],
	step: PlacePanelStep,
): T | null {
	const opened = step.opened === null ? undefined : list.find((item) => item.id === step.opened)

	if (opened !== undefined) return opened

	return !step.widened && group.length === 1 ? (group[0] ?? null) : null
}

/**
 * The trail of the drawer as steps that act. Every region step but the last
 * leads out to the map. The last leads to the region's list, where the reader is
 * not already on it; the group's step leads back to the group's list; and the
 * record itself leads nowhere, because it is where the reader already is.
 */
export function trailSteps({
	where,
	group,
	item,
	hasList,
	onNavigate,
	getRegionHref,
	onStepChange,
	getStepHref,
}: {
	/** The regions, from the drawn one down. */
	where: readonly string[]
	/** The name of the group's own step, or `null` where the list is the region's. */
	group: string | null
	/** The open record, or `null` on a list. */
	item: MapRecord | null
	/** Whether there is a list to go back to. */
	hasList: boolean
	onNavigate: (region: string) => void
	getRegionHref: (region: string) => string
	onStepChange: (step: PlacePanelStep) => void
	getStepHref: (step: PlacePanelStep) => string
}): PlaceTrailStep[] {
	const listLink = (widened: boolean): PlaceTrailStep['link'] => {
		const step = { opened: null, widened }

		return { href: getStepHref(step), onPick: () => onStepChange(step) }
	}

	// The region crumb lists the whole region. It acts where the group is a step of
	// its own under it, or where a record is open over a list to go back to.
	const regionLink = group !== null || (item !== null && hasList) ? listLink(true) : undefined

	const steps: PlaceTrailStep[] = where.map((region, index) => ({
		label: countryLabel(region),
		link:
			index < where.length - 1
				? { href: getRegionHref(region), onPick: () => onNavigate(region) }
				: regionLink,
	}))

	if (group !== null) {
		steps.push({ label: group, link: item === null ? undefined : listLink(false) })
	}

	if (item !== null) steps.push({ label: item.name })

	return steps
}

/** What the list body of a {@link SummaryDrawer} gets. */
export type SummaryDrawerList<T extends MapRecord> = {
	/** Every record of the step, before the caller narrows it. */
	list: readonly T[]
	/** The records that the caller's `narrow` lets through, in its order. */
	shown: readonly T[]
	/** Opens one record of the list, by id, as a step of the trail. */
	open: (id: string) => void
}

/** Props for {@link SummaryDrawer}. */
export type SummaryDrawerProps<T extends MapRecord> = {
	/**
	 * The records the picked dot stands for. One for a lone dot, several for a
	 * summary; empty closes the drawer.
	 */
	items: readonly T[]
	/**
	 * The regions of the picked records, from the drawn one down, empty where
	 * none holds them. A trip in more than one region has one of them here. The last step is what the list under it is.
	 *
	 * A trail rather than one name, because a summary dot on the world map often
	 * merges one town's worth of records: the country it drew in is the coarser
	 * answer, and the state every one of them shares is the one the reader can see
	 * it standing on.
	 */
	trail: readonly string[]
	/** Every record in the trail's last region: the list its crumb leads back to. */
	regionItems: readonly T[]
	/**
	 * The step of the trail that the panel shows. The caller holds it, so that the
	 * address carries it and a reload opens the panel on the same crumb.
	 */
	step: PlacePanelStep
	/** Moves the panel to another step of its trail. */
	onStepChange: (step: PlacePanelStep) => void
	/** The address that `onStepChange` writes, for the link of a crumb. */
	getStepHref: (step: PlacePanelStep) => string
	onOpenChange: (open: boolean) => void
	/** Takes the map to one of the trail's upper regions. */
	onNavigate: (region: string) => void
	/** The address that `onNavigate` writes, for the link of a crumb. */
	getRegionHref: (region: string) => string
	/**
	 * Narrows and orders the list of a step. Held by the caller, because the
	 * drawer keys the list on its identity.
	 */
	narrow: (list: readonly T[]) => readonly T[]
	/**
	 * The count that names a list with no region, such as `3 places`. Held by
	 * the caller, because the trail is keyed on its identity.
	 */
	count: (shown: readonly T[]) => string
	/**
	 * The name of a picked group's own step, such as `Portland` or `3 nearby`.
	 * Held by the caller, as `count` is.
	 */
	nameGroup: (group: readonly T[]) => string
	/** The menu of the open record, beside the close. */
	menu: (item: T) => ReactNode
	/** The body of the drawer over one record. */
	details: (item: T) => ReactNode
	/** The body of the drawer over a list. */
	list: (view: SummaryDrawerList<T>) => ReactNode
}

/**
 * The props that place the drawer: what it stands for, where, and on which
 * step. The nearby drawer takes these and gives the bodies.
 */
export type SummaryFrame<T extends MapRecord> = Pick<
	SummaryDrawerProps<T>,
	| 'items'
	| 'trail'
	| 'regionItems'
	| 'step'
	| 'onStepChange'
	| 'getStepHref'
	| 'onOpenChange'
	| 'onNavigate'
	| 'getRegionHref'
>

/**
 * The drawer that shows what a point stands for: a list of records, or
 * one record. The caller gives the bodies, the regions of the trail, and the
 * step. The drawer makes the crumbs of the trail, and {@link TrailDrawer} is its
 * frame.
 *
 * It is as tall as the step it is showing. One record leaves most of the map
 * up, including the dot that opened the panel; a region with records enough
 * takes the screen, because a step with that much to show is one the reader
 * came to read. The panel travels between the two rather than snapping, so the
 * resize reads as the crumb being followed instead of the panel moving under
 * the reader's hand.
 *
 * A summary dot opens as the list of the records it merged, under a step named
 * for them (their shared city, or a count) beneath the region they stand in.
 * The region crumb widens the list to every record in the region. A summary
 * that merged the whole region opens as the region's list, with no step of its
 * own. A lone dot opens straight into its record.
 *
 * The caller holds the step of the trail in the address, so a reload or a shared
 * link opens the panel on the same crumb, and the browser's Back button walks
 * back along the trail.
 */
export function SummaryDrawer<T extends MapRecord>({
	items,
	trail,
	regionItems,
	step,
	onStepChange,
	getStepHref,
	onOpenChange,
	onNavigate,
	getRegionHref,
	narrow,
	count,
	nameGroup,
	menu,
	details,
	list,
}: SummaryDrawerProps<T>) {
	const open = items.length > 0

	// The last group the drawer was given, and its step. The panel stays mounted
	// while it closes so the slide out plays, and a closing panel is handed an
	// empty group and the start step, so the body reads the last open ones rather
	// than the current ones, or it would blank or flip back to the list halfway
	// through its own exit.
	const held = useHeldOnClose(items, open)

	const heldStep = useHeldOnClose(step, open)

	// The list under the trail, and the group's own step over it where there is
	// one. See `drawerList` for which list that is.
	const { list: listed, group } = useMemo(
		() => drawerList(held, regionItems, heldStep.widened, nameGroup),
		[held, regionItems, heldStep.widened, nameGroup],
	)

	const shown = useMemo(() => narrow(listed), [listed, narrow])

	const item = drawerItem(held, listed, heldStep)

	// A record the map placed in no region falls back to the count, which is the
	// only other thing the group has to say about itself. Counted after the
	// narrowing, so the heading agrees with the rows under it.
	//
	// Held, because the fallback is a fresh array every render and the steps below
	// are keyed on this one: rebuilt each time, the memo under it never holds.
	const where = useMemo(() => (trail.length > 0 ? trail : [count(shown)]), [trail, shown, count])

	const steps = useMemo(
		() =>
			trailSteps({
				where,
				group,
				item,
				hasList: listed.length > 0,
				onNavigate,
				getRegionHref,
				onStepChange,
				getStepHref,
			}),
		[where, group, item, listed.length, onNavigate, getRegionHref, onStepChange, getStepHref],
	)

	return (
		<TrailDrawer
			open={open}
			onOpenChange={onOpenChange}
			steps={steps}
			menu={item ? menu(item) : null}
		>
			{item
				? details(item)
				: list({
						list: listed,
						shown,
						open: (id) => onStepChange({ opened: id, widened: heldStep.widened }),
					})}
		</TrailDrawer>
	)
}
