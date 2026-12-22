'use client'

import type { RefObject } from 'react'
import { useCallback, useEffect, useEffectEvent } from 'react'
import { focusDropped } from '../../primitives/focus/focus-dropped'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import type { Orientation } from '../../types/orientation'
import { getScroller } from '../../utilities/get-scroller'
import type { NavigationConfig } from '../../utilities/keyboard-navigation'
import {
	crossAxisDelta,
	isPageKey,
	nextIndexForKey,
	pageIndexForKey,
	pageRows,
	wrap,
} from '../../utilities/keyboard-navigation'
import { NO_HOVER_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { scrollWithin } from '../../utilities/scroll-within'
import { logicalArrowKey } from './logical-arrow'
import { isTypeaheadKey, useTypeahead } from './use-typeahead'

/**
 * The parts of a key press that roving reads. A React key event and a DOM key
 * event both have them. Thus a field whose keys come from the DOM, such as a
 * ProseMirror editor, can rove too.
 *
 * @internal
 */
export type RovingKeyEvent = Pick<
	KeyboardEvent,
	'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target' | 'preventDefault'
>

/**
 * Pluggable index-based item source for windowed roving. It lets
 * {@link useA11yRoving} navigate a list by index instead of querying the DOM.
 * Arrow / type-ahead therefore reach items outside a virtualized window.
 * Home/End do likewise, for a container that routes them to roving rather than
 * reserving them, as `Combobox`/`CommandPalette` do for the textbox caret.
 * `VirtualOptions` constructs and registers one from its `items` plus the
 * `getKey` / `isDisabled` / `getTextValue` props, while it windows.
 *
 * @internal
 */
export type VirtualItemSource = {
	/** Total number of items in the full (unwindowed) list. */
	count: number
	/**
	 * Stable id for the item at `index`. It must match the `id` that the row
	 * renders with, so that `aria-activedescendant` resolves once the row
	 * mounts.
	 */
	getKey: (index: number) => string
	/** Whether the item at `index` is disabled; navigation skips it. */
	isDisabled?: (index: number) => boolean
	/** Text value for type-ahead matching at `index`, in place of an element's accessible name. */
	getTextValue?: (index: number) => string
	/** Scrolls the item at `index` into the rendered window, mounting it if it was outside it. */
	scrollToIndex: (index: number, options?: { align?: 'auto' | 'center' | 'end' | 'start' }) => void
}

type RovingRowConfig = {
	/** Selector for the wrapper grouping an item with its action controls. */
	rowSelector: string
	/** Selector for the action controls themselves; disjoint from `itemSelector`. */
	actionSelector: string
}

/** Visible, enabled controls of a row in DOM order: its item plus its actions. */
function rowControls(
	row: HTMLElement,
	itemSelector: string,
	actionSelector: string,
): HTMLElement[] {
	return (
		queryItems(row, `${itemSelector}, ${actionSelector}`)
			.filter((el) => !el.matches(':disabled') && el.checkVisibility())
			// Spec orders selector-list matches by document position, but jsdom
			// (nwsapi) groups them by selector; sort so arrow order is the DOM order.
			.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
	)
}

/** All elements matching `selector` inside `container`. @internal */
export function queryItems(container: HTMLElement | null, selector: string): HTMLElement[] {
	if (!container) return []

	return Array.from(container.querySelectorAll<HTMLElement>(selector))
}

/**
 * The items that a key can reach: each `selector` match inside `container`
 * that is not `inert` and has no `inert` ancestor. An `m` element is such an
 * ancestor while it exits. In focus mode, an item that is not rendered is not
 * reachable either, such as an item in a `display: none` part. Such an item
 * cannot take the focus, so a move to it would leave the focus where it was.
 *
 * @remarks
 * The caller makes sure that `container` itself has no inert ancestor, so the
 * `[inert] *` clause reads only the subtree.
 *
 * @internal
 */
function reachableItems(
	container: HTMLElement | null,
	selector: string,
	virtual: boolean,
): HTMLElement[] {
	const items = queryItems(container, `:is(${selector}):not([inert], [inert] *)`)

	return virtual ? items : items.filter((item) => item.checkVisibility())
}

/**
 * The `items` of `container` that no `inert` inside it holds: each item with no
 * `inert` on itself or on an ancestor below `container`. An `inert` on
 * `container` or above it holds each item alike, so it does not count. Thus
 * the Tab stop is in place when the layer goes live.
 *
 * @internal
 */
function liveItems(container: HTMLElement, items: HTMLElement[]): HTMLElement[] {
	return items.filter((item) => {
		const inert = item.closest('[inert]')

		return !inert || inert === container || !container.contains(inert)
	})
}

/**
 * The selector of the option that has the active marker of virtual mode. The
 * `role` leaves out a pressed button in a row, which also has `data-active`.
 */
const ACTIVE_ROW = '[role="option"][data-active]'

/**
 * Move the virtual-mode active marker to `items[index]`: shifts `data-active`
 * and, when `activeDescendantRef` is given, points `aria-activedescendant` on
 * the owner at the active item. By default it also mirrors `aria-selected`
 * onto the items, where the highlight doubles as selection (the command
 * palette model). Pass `ariaSelected: false` when items carry their own
 * `aria-selected` for a stored value (e.g. a combobox). That keeps the
 * highlight a pure focus cue.
 * Pass a negative `index` (or an empty list) to clear the active state. The
 * `data-active` marker identifies the prior active item; callers don't track
 * an index. Pass the `container` of the list when `items` can leave out the
 * prior item, as when its row became disabled after it took the marker.
 *
 * @internal
 */
export function setVirtualActive(
	items: HTMLElement[],
	index: number,
	activeDescendantRef?: RefObject<HTMLElement | null>,
	{
		ariaSelected = true,
		container,
	}: { ariaSelected?: boolean; container?: HTMLElement | null } = {},
): void {
	const prev =
		items.find((el) => el.dataset.active !== undefined) ??
		container?.querySelector<HTMLElement>(ACTIVE_ROW)

	const next = index >= 0 ? items[index] : undefined

	prev?.removeAttribute('data-active')

	next?.setAttribute('data-active', '')

	if (activeDescendantRef) {
		if (ariaSelected) {
			prev?.setAttribute('aria-selected', 'false')

			next?.setAttribute('aria-selected', 'true')
		}

		const controller = activeDescendantRef.current

		if (next?.id) controller?.setAttribute('aria-activedescendant', next.id)
		else controller?.removeAttribute('aria-activedescendant')
	}
}

/**
 * Clear the virtual-mode active marker: drops the owner's
 * `aria-activedescendant`. The named reset counterpart to {@link setVirtualActive},
 * so callers express intent as `clearVirtualActive(ref)` rather than the cryptic
 * `setVirtualActive([], -1, ref)`. It does not touch the rows. A `Portal` keeps
 * the rows of a closing panel mounted through the exit animation, and they keep
 * `data-active` until they unmount. To clear them, call {@link setVirtualActive}
 * with the rows and -1.
 *
 * @internal
 */
export function clearVirtualActive(activeDescendantRef: RefObject<HTMLElement | null>): void {
	setVirtualActive([], -1, activeDescendantRef)
}

/** The id `source` mints for `index`, or undefined out of range. @internal */
function resolveVirtualItemId(source: VirtualItemSource, index: number): string | undefined {
	return index >= 0 && index < source.count ? source.getKey(index) : undefined
}

/**
 * The id of the row that has the virtual highlight, or undefined when there is
 * none. Under a source, `aria-activedescendant` of the owner is the one record of it.
 * An index names a different row after an insert, a removal, or a sort, and a
 * row out of the window has no `data-active` marker in the DOM.
 *
 * @internal
 */
function virtualActiveId(activeDescendantRef: RefObject<HTMLElement | null>): string | undefined {
	return activeDescendantRef.current?.getAttribute('aria-activedescendant') ?? undefined
}

/**
 * The index whose id `source` mints as `id`, or -1 when none does. The current
 * index of an indexed source comes from an id: the focused row in focus mode,
 * and the row of the highlight in virtual mode ({@link virtualActiveId}).
 *
 * @internal
 */
export function resolveVirtualItemIndex(source: VirtualItemSource, id: string | undefined): number {
	if (!id) return -1

	for (let index = 0; index < source.count; index++) {
		if (source.getKey(index) === id) return index
	}

	return -1
}

/**
 * Syncs the DOM to the logical active id for an indexed source:
 *
 * - Clears a stale `data-active` row.
 * - Points the owner's `aria-activedescendant` at `id`, even before the row
 *   mounts. A row out of the window is not in the DOM yet.
 * - Marks `data-active`/`aria-selected` on it once it is.
 *
 * Idempotent, so it is safe to call again once a row that wasn't mounted the
 * first time appears.
 *
 * @returns True once `id`'s row is confirmed active in the DOM (already was,
 * or just applied). False when there's no id to apply, or its row isn't
 * mounted inside `container` yet. It is the signal callers use to decide
 * whether to keep watching for it.
 * @internal
 */
function applyVirtualActiveDom(
	container: HTMLElement | null,
	id: string | undefined,
	activeDescendantRef: RefObject<HTMLElement | null> | undefined,
	ariaSelected: boolean,
): boolean {
	const mirrorsSelected = ariaSelected && activeDescendantRef !== undefined

	const prev = container?.querySelector<HTMLElement>(ACTIVE_ROW)

	if (prev && prev.id !== id) {
		prev.removeAttribute('data-active')

		if (mirrorsSelected) prev.setAttribute('aria-selected', 'false')
	}

	const controller = activeDescendantRef?.current

	if (id) controller?.setAttribute('aria-activedescendant', id)
	else controller?.removeAttribute('aria-activedescendant')

	if (!id) return false

	// `aria-activedescendant` ids are document-unique by spec; resolve through
	// the document, not a container query, and confirm it's actually inside
	// `container` before touching it.
	const next = document.getElementById(id)

	if (!next || !container?.contains(next)) return false

	if (next.dataset.active === undefined) {
		next.setAttribute('data-active', '')

		if (mirrorsSelected) next.setAttribute('aria-selected', 'true')
	}

	return true
}

/**
 * The in-flight mount watcher per container. Each navigation owns at most one.
 * {@link setVirtualActiveIndexed} disconnects the previous one up front, so a
 * superseded watcher doesn't linger (or stack) waiting for a mutation that
 * never comes.
 *
 * @internal
 */
const pendingMountWatchers = new WeakMap<HTMLElement, MutationObserver>()

/**
 * Calls `apply` on each mutation of `container` until it returns true. A
 * windowed target scrolled into view via `scrollToIndex` doesn't mount
 * synchronously, since the virtualizer re-renders on its own schedule.
 *
 * @internal
 */
function watchUntil(container: HTMLElement, apply: () => boolean): void {
	const observer = new MutationObserver(() => {
		if (apply()) observer.disconnect()
	})

	pendingMountWatchers.set(container, observer)

	observer.observe(container, { childList: true, subtree: true })
}

/**
 * Indexed-source counterpart to {@link setVirtualActive}:
 *
 * - Points the owner's `aria-activedescendant` at the id of the row, which is
 *   the record of the highlight ({@link virtualActiveId}).
 * - Scrolls it into the window via the source's `scrollToIndex`.
 * - Applies the DOM highlight immediately if the row is already mounted, else
 *   watches `container` until it mounts.
 *
 * Pass a negative `index` (or a null `source`) to clear, matching
 * {@link setVirtualActive}.
 *
 * @internal
 */
export function setVirtualActiveIndexed(
	container: HTMLElement | null,
	source: VirtualItemSource | null,
	index: number,
	activeDescendantRef: RefObject<HTMLElement | null>,
	{ ariaSelected = true }: { ariaSelected?: boolean } = {},
): void {
	// This navigation supersedes any watcher still waiting on a prior target.
	if (container) pendingMountWatchers.get(container)?.disconnect()

	if (!source || index < 0) {
		applyVirtualActiveDom(container, undefined, activeDescendantRef, ariaSelected)

		return
	}

	source.scrollToIndex(index, { align: 'auto' })

	const id = resolveVirtualItemId(source, index)

	const applied = applyVirtualActiveDom(container, id, activeDescendantRef, ariaSelected)

	if (!applied && container && id) {
		// A stale watcher (superseded by a newer move that already changed the
		// highlight) disconnects instead of applying an outdated one.
		watchUntil(
			container,
			() =>
				virtualActiveId(activeDescendantRef) !== id ||
				applyVirtualActiveDom(container, id, activeDescendantRef, ariaSelected),
		)
	}
}

/**
 * Clears the highlight of an owner and the marker of its row in `container`:
 * the named reset counterpart to {@link setVirtualActiveIndexed}. It reads no
 * source, so it also clears a list with none. Unlike {@link clearVirtualActive},
 * it touches the rows, so a panel that opens again in its exit shows no row of
 * the last open.
 *
 * @internal
 */
export function clearVirtualActiveIndexed(
	container: HTMLElement | null,
	activeDescendantRef: RefObject<HTMLElement | null>,
	options?: { ariaSelected?: boolean },
): void {
	setVirtualActiveIndexed(container, null, -1, activeDescendantRef, options)
}

/**
 * Focus-mode counterpart to {@link setVirtualActiveIndexed}. It scrolls the
 * item at `index` into the window and moves real focus to its row. The move
 * is at once when the row is mounted, else when the row mounts. A later move disconnects the
 * watcher of an earlier one, so a superseded target never takes focus. A focus
 * that went to an element outside `container` before the row mounts stays there.
 *
 * @internal
 */
export function focusVirtualIndexed(
	container: HTMLElement | null,
	source: VirtualItemSource,
	index: number,
): void {
	if (container) pendingMountWatchers.get(container)?.disconnect()

	source.scrollToIndex(index, { align: 'auto' })

	const id = resolveVirtualItemId(source, index)

	if (!id || !container) return

	const focusRow = (): boolean => {
		const row = document.getElementById(id)

		if (!row || !container.contains(row)) return false

		if (focusDropped() || container.contains(document.activeElement)) focusFromInput(row)

		return true
	}

	if (!focusRow()) watchUntil(container, focusRow)
}

/**
 * Whether a seed puts the highlight on a list of `count` items. An empty list
 * gets no highlight. A device with no hover gets none either, as
 * {@link seedVirtualTopMatch} tells.
 *
 * @internal
 */
function seedsHighlight(count: number): boolean {
	// The count test comes first: an empty list clears on every device, so it
	// needs no media query.
	return count > 0 && !matchesMediaQuery(NO_HOVER_QUERY)
}

/**
 * The index that {@link seedVirtualTopMatch} seats under `source`, or -1 when
 * the seed clears. {@link isVirtualTopMatchSeated} reads the same index.
 *
 * @internal
 */
function seededSourceIndex(source: VirtualItemSource): number {
	return seedsHighlight(source.count) ? virtualTopMatchIndex(source) : -1
}

/**
 * The index that {@link seedVirtualTopMatch} seats under `source` on a device
 * with hover: the first index that `isDisabled` does not mark. It is -1 when
 * `source` holds no enabled item.
 *
 * @internal
 */
export function virtualTopMatchIndex(source: VirtualItemSource): number {
	for (let index = 0; index < source.count; index++) {
		if (!source.isDisabled?.(index)) return index
	}

	return -1
}

/**
 * Seeds the virtual highlight to the top match, or clears it when there is
 * none. Under a source that a `VirtualOptions` has registered, the top match is
 * the first index that `isDisabled` does not mark
 * ({@link virtualTopMatchIndex}). Else it is the first DOM `itemSelector`
 * match, and the selector of each owner leaves out a disabled row. The
 * owner-side move `Combobox` and `CommandPalette` make when the result set
 * changes under the reader, so `data-active` / `aria-activedescendant` always
 * point at a live option. Kept here so the source-vs-DOM branch stays in one
 * place as more owners adopt an indexed source.
 *
 * The seated row scrolls into view, so Enter does not run a row that the
 * reader cannot see. The indexed path scrolls through `scrollToIndex`, and the
 * DOM path through {@link scrollWithin}. An owner that seeds again when the
 * results change under an unchanged query reads
 * {@link isVirtualTopMatchSeated} first. Thus a change that keeps the top match
 * does not scroll the list back to it.
 *
 * On a device with no hover ({@link NO_HOVER_QUERY}), it clears the highlight.
 * The reader taps a row there, so a seeded row looks like a row that they
 * picked. An arrow key still sets the highlight. An owner that seats the
 * highlight for an explicit key calls {@link setVirtualActiveIndexed} instead.
 *
 * @internal
 */
export function seedVirtualTopMatch(
	container: HTMLElement | null,
	itemSelector: string,
	source: VirtualItemSource | null,
	activeDescendantRef: RefObject<HTMLElement | null>,
	options?: { ariaSelected?: boolean },
): void {
	if (source) {
		setVirtualActiveIndexed(
			container,
			source,
			seededSourceIndex(source),
			activeDescendantRef,
			options,
		)

		return
	}

	const items = queryItems(container, itemSelector)

	const index = seedsHighlight(items.length) ? 0 : -1

	setVirtualActive(items, index, activeDescendantRef, { ...options, container })

	const seated = items[index]

	if (seated) scrollWithin(seated, { block: 'nearest' })
}

/**
 * Whether the highlight sits where {@link seedVirtualTopMatch} puts it, so that
 * a seed does not move it. Under a `source`, that is the id of the top match.
 * Else it is the first DOM match, which must also carry
 * `data-active`: a row that mounts again with the same id has no marker.
 *
 * @internal
 */
export function isVirtualTopMatchSeated(
	container: HTMLElement | null,
	itemSelector: string,
	source: VirtualItemSource | null,
	activeDescendantRef: RefObject<HTMLElement | null>,
): boolean {
	const activeId = virtualActiveId(activeDescendantRef)

	if (source) return activeId === resolveVirtualItemId(source, seededSourceIndex(source))

	// A seed seats the first row, so the check reads that row alone.
	const first = container?.querySelector<HTMLElement>(itemSelector)

	const top = first && seedsHighlight(1) ? first : undefined

	if (!top) return activeId === undefined

	return activeId === top.id && top.dataset.active !== undefined
}

/**
 * Keeps a moved highlight on its row when the rows change around it. Under a
 * `source`, the row exists while the source mints its id. A row out of the window is not in the DOM. Without a `source`, the row
 * exists while it is in `container`. A row that mounts again with the same id
 * takes the marker again.
 *
 * @returns False when the row is gone, so that a seed must take the highlight.
 * No highlight is not a row that went.
 *
 * @internal
 */
function keepVirtualActiveRow(
	container: HTMLElement | null,
	source: VirtualItemSource | null,
	activeDescendantRef: RefObject<HTMLElement | null>,
	{ ariaSelected = true }: { ariaSelected?: boolean } = {},
): boolean {
	const id = virtualActiveId(activeDescendantRef)

	if (!id) return true

	if (source && resolveVirtualItemIndex(source, id) === -1) return false

	const mounted = applyVirtualActiveDom(container, id, activeDescendantRef, ariaSelected)

	return mounted || source !== null
}

/**
 * The origin of a virtual highlight, which {@link followVirtualHighlight}
 * reads when the rows change:
 *
 * - `'empty'`: the highlight is empty by design, as after a plain open.
 * - `'seeded'`: a filter change put the highlight on the top match, or found no
 *   row for it.
 * - `'moved'`: a key set the highlight.
 *
 * @internal
 */
export type HighlightOrigin = 'empty' | 'seeded' | 'moved'

/**
 * Seeds the highlight again through {@link seedVirtualTopMatch} when the rows
 * change under an unchanged query and the origin calls for it. It records the
 * seed in `originRef`. An empty highlight stays empty. A seeded highlight
 * follows the top match: it takes a seed when it is not where
 * {@link isVirtualTopMatchSeated} reads it. A moved highlight stays while its
 * row exists, at each index that the row moves to: it takes a seed when
 * {@link keepVirtualActiveRow} finds no row.
 *
 * @returns Whether the highlight took a seed.
 *
 * @internal
 */
export function followVirtualHighlight(
	originRef: RefObject<HighlightOrigin>,
	container: HTMLElement | null,
	itemSelector: string,
	source: VirtualItemSource | null,
	activeDescendantRef: RefObject<HTMLElement | null>,
	options?: { ariaSelected?: boolean },
): boolean {
	const origin = originRef.current

	if (origin === 'empty') return false

	const stale =
		origin === 'seeded'
			? !isVirtualTopMatchSeated(container, itemSelector, source, activeDescendantRef)
			: !keepVirtualActiveRow(container, source, activeDescendantRef, options)

	if (!stale) return false

	seedVirtualTopMatch(container, itemSelector, source, activeDescendantRef, options)

	originRef.current = 'seeded'

	return true
}

/**
 * Runs the key handler of a virtual roving list. A key that moves the
 * highlight makes it the user's, so `originRef` records `'moved'`. A move
 * writes `aria-activedescendant` on `activeDescendant` before the handler
 * returns, also for a row of a source that is not mounted yet.
 *
 * @internal
 */
export function runRovingKey(
	originRef: RefObject<HighlightOrigin>,
	activeDescendant: HTMLElement | null,
	run: () => void,
): void {
	const before = activeDescendant?.getAttribute('aria-activedescendant')

	run()

	if (activeDescendant?.getAttribute('aria-activedescendant') !== before) {
		originRef.current = 'moved'
	}
}

/**
 * Seat the single focus-mode Tab stop: `active` takes `tabIndex=0` and every
 * other item `-1`. Writes only on divergence; a MutationObserver watches
 * `tabindex` and fires on every edit. Pass `undefined` to demote all.
 *
 * @internal
 */
export function seatTabStop(items: HTMLElement[], active: HTMLElement | undefined): void {
	for (const item of items) {
		const desired = item === active ? 0 : -1

		if (item.tabIndex !== desired) item.tabIndex = desired
	}
}

/**
 * The item in the row of `target`, when `target` is a different control in that
 * row. Focus that moves to an affix action keeps the resting stop on the item
 * of the row. Thus Tab enters again on an item, never on an action.
 *
 * @internal
 */
function rowAnchor(
	target: EventTarget | null,
	items: HTMLElement[],
	rowSelector: string | undefined,
): HTMLElement | undefined {
	if (!rowSelector || !(target instanceof HTMLElement)) return undefined

	const row = target.closest(rowSelector)

	return row ? items.find((item) => row.contains(item)) : undefined
}

/**
 * The item that holds the focus-mode Tab stop, when exactly one item has
 * `tabIndex=0`. With `manageTabIndex`, this is the item where the user roved,
 * else the item that the hook seated.
 *
 * @internal
 */
export function rovedStop(items: HTMLElement[]): HTMLElement | undefined {
	const tabbable = items.filter((item) => item.tabIndex === 0)

	return tabbable.length === 1 ? tabbable[0] : undefined
}

/**
 * Resolves which item holds the focus-mode resting stop:
 *
 * - The focused item if any.
 * - Else the `activeSelector` match, when `followCurrent` is set.
 * - Else `seated`, the item that the hook last gave the stop, while it keeps
 *   `tabIndex=0`. A native button or link that mounts is tabbable too, so a
 *   count of the stops alone loses the item where the user roved.
 * - Else the single existing stop, where the user has roved.
 * - Else the `activeSelector` match.
 * - Else the first item.
 *
 * @internal
 */
function resolveRestingStop(
	items: HTMLElement[],
	activeSelector: string | undefined,
	followCurrent = false,
	seated?: HTMLElement,
): HTMLElement | undefined {
	const focused = items.find((item) => item === document.activeElement)

	if (focused) return focused

	const bySelector = activeSelector ? items.find((item) => item.matches(activeSelector)) : undefined

	if (followCurrent && bySelector) return bySelector

	if (seated && seated.tabIndex === 0 && items.includes(seated)) return seated

	const roved = rovedStop(items)

	if (roved) return roved

	return bySelector ?? items[0]
}

/**
 * Per-keystroke dependencies for the move handlers, resolved once in the
 * callback so each helper keeps a flat signature.
 */
type RovingKeyContext = {
	items: HTMLElement[]
	virtual: boolean
	manageTabIndex: boolean
	activeDescendantRef: RefObject<HTMLElement | null> | undefined
	manageAriaSelected: boolean
	container: HTMLElement | null
	/** Set when navigating an indexed source instead of `items`. */
	itemSource: VirtualItemSource | null
}

/**
 * Resolves the per-keystroke {@link RovingKeyContext} plus the current active
 * element and index. It is null when there's nothing to navigate: `items` is
 * empty in DOM mode, or `itemSource.count` is 0 in indexed mode. It is also
 * null when `container` has an `inert` ancestor. `items` leaves out each item
 * under an inert ancestor ({@link reachableItems}). Indexed mode
 * (an `itemSource`, paired with `activeDescendantRef` in virtual mode) reads the
 * current index off the source, instead of a DOM scan
 * ({@link resolveIndexedCurrentIndex}). A DOM scan cannot see an active row
 * that is not mounted.
 *
 * @internal
 */
function resolveContext(
	container: HTMLElement | null,
	itemSelector: string,
	mode: 'focus' | 'virtual',
	config: {
		itemSource: VirtualItemSource | null
		manageTabIndex: boolean
		activeDescendantRef: RefObject<HTMLElement | null> | undefined
		manageAriaSelected: boolean
	},
): { context: RovingKeyContext; active: HTMLElement | null; currentIndex: number } | null {
	const virtual = mode === 'virtual'

	// An inert container has nothing that a key can reach. In virtual mode, focus
	// stays on an owner outside it, such as the trigger of a closing menu.
	if (container?.closest('[inert]')) return null

	// None of the keydown paths of indexed mode read `items`. Skip the DOM query
	// (and the array allocation), which would otherwise run for a dead value on
	// every keystroke, arrow-key auto-repeat included. Virtual mode also needs
	// `activeDescendantRef`, whose element holds the id of the active row.
	const indexed =
		config.itemSource && (!virtual || config.activeDescendantRef) ? config.itemSource : null

	const items = indexed ? [] : reachableItems(container, itemSelector, virtual)

	const itemCount = indexed ? indexed.count : items.length

	if (itemCount === 0) return null

	const active = document.activeElement as HTMLElement | null

	const currentIndex = indexed
		? resolveIndexedCurrentIndex(indexed, virtual, active, config.activeDescendantRef)
		: resolveDomCurrentIndex(items, virtual, active)

	return {
		context: {
			items,
			virtual,
			manageTabIndex: config.manageTabIndex,
			activeDescendantRef: config.activeDescendantRef,
			manageAriaSelected: config.manageAriaSelected,
			container,
			itemSource: indexed,
		},
		active,
		currentIndex,
	}
}

/**
 * The indexed-mode current index: the row of the highlight in virtual mode, and
 * the focused row in focus mode. It is -1 when the source no longer has the row,
 * and the key then enters the list as it does with no highlight.
 *
 * @internal
 */
function resolveIndexedCurrentIndex(
	source: VirtualItemSource,
	virtual: boolean,
	active: HTMLElement | null,
	activeDescendantRef: RefObject<HTMLElement | null> | undefined,
): number {
	const id = virtual && activeDescendantRef ? virtualActiveId(activeDescendantRef) : active?.id

	return resolveVirtualItemIndex(source, id)
}

/** The DOM-mode current index: the `data-active` item in virtual mode, the focused item otherwise. @internal */
function resolveDomCurrentIndex(
	items: HTMLElement[],
	virtual: boolean,
	active: HTMLElement | null,
): number {
	return virtual
		? items.findIndex((el) => el.dataset.active !== undefined)
		: items.indexOf(active as HTMLElement)
}

/**
 * {@link nextIndexForKey} extended to skip indices `isDisabled` marks. It
 * walks from the naive target in the key's implied direction, wrapping until
 * it finds an enabled index or exhausts the source (returns null). DOM-mode
 * roving gets disabled-skipping for free, because `itemSelector` excludes
 * disabled rows from `items` entirely. An index-based source has no DOM to
 * filter, so the walk is explicit. Grid (`cols`) navigation is out of scope:
 * `itemSource` targets flat option lists, so the walk always treats `key` as
 * linear.
 *
 * @internal
 */
function nextEnabledIndex(
	key: string,
	currentIndex: number,
	count: number,
	config: NavigationConfig,
	isDisabled: ((index: number) => boolean) | undefined,
): number | null {
	const base = nextIndexForKey(key, currentIndex, count, config)

	if (base === null || !isDisabled || !isDisabled(base)) return base

	const forward = config.orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown'

	const direction = key === 'Home' || key === forward ? 1 : -1

	let index = base

	for (let steps = 0; steps < count; steps++) {
		index = wrap(index + direction, count)

		if (index === currentIndex) return null

		if (!isDisabled(index)) return index
	}

	return null
}

/** Inputs to {@link processRowContext} for resolving row cross-axis navigation. */
type RowContextOptions = {
	items: HTMLElement[]
	itemSelector: string
	actionSelector: string | undefined
	rowSelector: string | undefined
	orientation: NavigationConfig['orientation']
	cols: NavigationConfig['cols']
	virtual: boolean
}

/**
 * Moves to `items[index]`, or to the item at `index` of an indexed source:
 * real focus in focus mode, the virtual marker in virtual mode. A
 * `scrollWithin` rides the DOM-backed virtual path, where the indexed paths
 * leave scrolling to the virtualizer.
 *
 * @internal
 */
function moveTo(index: number, context: RovingKeyContext): void {
	if (!context.virtual && context.itemSource) {
		focusVirtualIndexed(context.container, context.itemSource, index)

		return
	}

	if (!context.virtual) {
		const next = context.items[index]

		if (!next) return

		// Carry the resting stop to the newly focused item; leaving and
		// re-Tabbing into the widget returns to this item. An item of a nearer
		// roving container has the stop of that container, so the stop stays.
		if (context.manageTabIndex && !ownedByNearerRoving(next, context.container)) {
			seatTabStop(ownItems(context.items, context.container), next)
		}

		focusFromInput(next)

		return
	}

	if (context.itemSource && context.activeDescendantRef) {
		setVirtualActiveIndexed(
			context.container,
			context.itemSource,
			index,
			context.activeDescendantRef,
			{ ariaSelected: context.manageAriaSelected },
		)

		return
	}

	setVirtualActive(context.items, index, context.activeDescendantRef, {
		ariaSelected: context.manageAriaSelected,
		container: context.container,
	})

	const next = context.items[index]

	if (next) scrollWithin(next, { block: 'nearest' })
}

/**
 * Routes a keypress when focus sits on a row's action control. Cross-axis
 * arrows move through the row's own controls. Main-axis moves anchor to the
 * row's item, so Up / Down reach the adjacent row.
 *
 * @returns `handled` plus the (possibly anchored) current index for the
 * main-axis fallthrough.
 * @internal
 */
function processRowContext(
	event: RovingKeyEvent,
	key: string,
	container: HTMLElement | null,
	active: HTMLElement | null,
	currentIndex: number,
	options: RowContextOptions,
): { handled: boolean; currentIndex: number } {
	const { items, itemSelector, actionSelector, rowSelector, orientation, cols, virtual } = options

	const row =
		!virtual && rowSelector && actionSelector && cols === undefined
			? active?.closest<HTMLElement>(rowSelector)
			: undefined

	if (!row || !container?.contains(row)) return { handled: false, currentIndex }

	const index = currentIndex === -1 ? items.findIndex((item) => row.contains(item)) : currentIndex

	const crossDelta = crossAxisDelta(key, orientation ?? 'vertical')

	if (crossDelta === null || !actionSelector || hasBrowserModifier(event))
		return { handled: false, currentIndex: index }

	const controls = rowControls(row, itemSelector, actionSelector)

	const controlIndex = controls.indexOf(active as HTMLElement)

	if (controlIndex === -1) return { handled: false, currentIndex: index }

	event.preventDefault()

	// Clamped at the row edges, unlike the wrapping main axis.
	focusFromInput(controls[controlIndex + crossDelta])

	return { handled: true, currentIndex: index }
}

/**
 * Clicks an item with the modifier keys of a key event. A link row then acts
 * as a click with those keys does. A router link reads the keys, and lets the
 * browser open a new tab for Ctrl or Cmd. As with `HTMLElement.click()`, the
 * click bubbles and crosses a shadow root, and a handler can cancel it.
 *
 * @remarks A caller can pass an event after its dispatch ends, when
 * `currentTarget` is null. Thus the keys come from the fields of the event.
 * @internal
 */
function clickWithKeyModifiers(item: HTMLElement | null | undefined, event: RovingKeyEvent): void {
	item?.dispatchEvent(
		new MouseEvent('click', {
			bubbles: true,
			cancelable: true,
			composed: true,
			altKey: event.altKey,
			ctrlKey: event.ctrlKey,
			metaKey: event.metaKey,
			shiftKey: event.shiftKey,
		}),
	)
}

/**
 * Virtual mode: the activation key clicks the active item, with the modifier
 * keys of the key event.
 *
 * @returns True once the key belongs to activation so the caller stops.
 * @internal
 */
function handleActivationKey(
	event: RovingKeyEvent,
	context: RovingKeyContext,
	currentIndex: number,
	activationKey: string | readonly string[] | null,
): boolean {
	if (!context.virtual || !activationKey) return false

	const keys = Array.isArray(activationKey) ? activationKey : [activationKey]

	if (!keys.includes(event.key)) return false

	if (currentIndex === -1) return true

	event.preventDefault()

	if (context.itemSource) {
		const id = resolveVirtualItemId(context.itemSource, currentIndex)

		const node = id ? document.getElementById(id) : null

		// A jump landed on a not-yet-mounted row (the move's mount watcher
		// hasn't caught up yet); nothing to click until it renders. A row under an
		// inert ancestor exits, so it takes no click either.
		if (!node?.closest('[inert]')) clickWithKeyModifiers(node, event)

		return true
	}

	clickWithKeyModifiers(context.items[currentIndex], event)

	return true
}

/**
 * Type-ahead jump; runs ahead of the focus-empty guard so a letter can enter
 * the list even when nothing is active yet.
 *
 * @returns True once the key is a type-ahead key.
 * @internal
 */
function handleTypeahead(
	event: RovingKeyEvent,
	context: RovingKeyContext,
	currentIndex: number,
	matchers: ReturnType<typeof useTypeahead>,
	typeahead: boolean,
): boolean {
	if (!typeahead || !isTypeaheadKey(event)) return false

	// A key with no match also belongs to type-ahead, so it does not get to the
	// main-axis navigation.
	jumpToTyped(event, context, currentIndex, matchers)

	return true
}

/**
 * Moves to the item whose label starts with the typed text, `event.key` included.
 *
 * @returns Whether an item matched.
 * @internal
 */
function jumpToTyped(
	event: RovingKeyEvent,
	context: RovingKeyContext,
	currentIndex: number,
	matchers: ReturnType<typeof useTypeahead>,
): boolean {
	const source = context.itemSource

	// No text values to match against.
	if (source && !source.getTextValue) return false

	const index = source?.getTextValue
		? matchers.matchIndexed(
				source.count,
				source.getTextValue,
				source.isDisabled,
				event.key,
				currentIndex,
			)
		: matchers.match(context.items, event.key, currentIndex)

	if (index === null) return false

	event.preventDefault()

	moveTo(index, context)

	return true
}

/**
 * The mark that each live roving container carries. A container that holds
 * another roving container reads it to find the nearest one.
 */
const ROVING_ROOT = 'data-roving-root'

/**
 * Whether a nearer roving container inside `container` holds the target of the
 * key. That container moves the focus for the key, so `container` does not
 * move it again. Without this rule, a Segment in a Toolbar moves two items for
 * each arrow key. A target outside `container`, such as the input that holds
 * the focus in virtual mode, belongs to no nearer container.
 *
 * @internal
 */
function ownedByNearerRoving(target: EventTarget | null, container: HTMLElement | null): boolean {
	if (!container || !(target instanceof Element)) return false

	const nearest = target.closest(`[${ROVING_ROOT}]`)

	return nearest !== null && nearest !== container && container.contains(nearest)
}

/**
 * The items of `container` that no nearer roving container holds. The Tab
 * stop of an item in a nearer container belongs to that container, as its
 * keys do ({@link ownedByNearerRoving}). Without this rule, the two containers
 * each write the `tabIndex` of the item, and their observers write it again
 * with no end. A Segment after a button in a Toolbar then stops the page.
 *
 * @internal
 */
function ownItems(items: HTMLElement[], container: HTMLElement | null): HTMLElement[] {
	return items.filter((item) => !ownedByNearerRoving(item, container))
}

/**
 * Whether the hook takes a key: it navigates, and no nearer roving container
 * holds the target of the key ({@link ownedByNearerRoving}).
 *
 * @internal
 */
function takesKey(enabled: boolean, target: EventTarget | null, container: HTMLElement | null) {
	return enabled && !ownedByNearerRoving(target, container)
}

/**
 * Focus-mode `Escape`: drops focus from the item inside `container`. Virtual
 * mode is out of scope, because its focus sits on an owning input.
 *
 * @returns True once the key is `Escape` and the option is on, so the caller stops.
 * @internal
 */
function handleEscapeBlur(
	event: RovingKeyEvent,
	container: HTMLElement | null,
	escapeBlurs: boolean,
	mode: 'focus' | 'virtual',
): boolean {
	if (!escapeBlurs || mode !== 'focus' || event.key !== 'Escape') return false

	const active = container?.ownerDocument.activeElement

	if (active instanceof HTMLElement && container?.contains(active)) active.blur()

	return true
}

/**
 * Focus-mode Tab containment: Tab / Shift+Tab step to the next / previous item
 * instead of leaving the widget, wrapping at both ends. With focus resting on
 * the container rather than an item (`currentIndex` -1), Tab enters at the
 * first item and Shift+Tab at the last. Virtual mode is out of scope. Its
 * focus sits on an owning input that the user must be able to Tab away from.
 *
 * @returns True once the key is Tab and the trap is on, so the caller stops.
 * @internal
 */
function handleTabTrap(
	event: RovingKeyEvent,
	context: RovingKeyContext,
	currentIndex: number,
	trapTab: boolean,
): boolean {
	if (!trapTab || context.virtual || event.key !== 'Tab') return false

	event.preventDefault()

	const count = context.itemSource?.count ?? context.items.length

	const step = event.shiftKey ? -1 : 1

	// From nothing focused (the container holds it), Tab enters at the head and
	// Shift+Tab at the tail. An indexed source has no selector that leaves out a
	// disabled row, so the walk skips each one, as the arrows do.
	let index = wrap((currentIndex === -1 && event.shiftKey ? count : currentIndex) + step, count)

	for (let steps = 1; steps < count && context.itemSource?.isDisabled?.(index); steps++) {
		index = wrap(index + step, count)
	}

	moveTo(index, context)

	return true
}

/**
 * The rows that one page moves when the list has no height to measure, as in
 * jsdom.
 */
const PAGE_FALLBACK_ROWS = 10

/**
 * The rows that one page of the list of `context` moves ({@link pageRows}). The
 * row is the current item, else the first item that is in the DOM. A windowed
 * list mounts only some of its rows, and they have one height. The scrollport
 * is the scroller of that row. It can be inside the container, such as the
 * viewport of a Menu under its title, so the container is not the scrollport.
 *
 * @internal
 */
function pageStep(context: RovingKeyContext, currentIndex: number, itemSelector: string): number {
	const row =
		context.items[Math.max(currentIndex, 0)] ??
		context.container?.querySelector<HTMLElement>(itemSelector)

	const viewport = (row && getScroller(row.parentElement)?.clientHeight) ?? 0

	return pageRows(viewport, row?.offsetHeight ?? 0, PAGE_FALLBACK_ROWS)
}

/**
 * {@link pageIndexForKey} extended to skip indices that `isDisabled` marks. From
 * a disabled target, it walks on in the direction of the key. At the end of
 * the list, it walks back to the nearest enabled index. The active index is
 * enabled, so the walk back stops there at the latest. It returns null when no
 * item is active and no index is enabled.
 *
 * @internal
 */
function nextEnabledPageIndex(
	key: string,
	currentIndex: number,
	count: number,
	page: number,
	isDisabled: ((index: number) => boolean) | undefined,
): number | null {
	const base = pageIndexForKey(key, currentIndex, count, page)

	if (base === null || !isDisabled || !isDisabled(base)) return base

	const step = key === 'PageDown' ? 1 : -1

	for (let index = base + step; index >= 0 && index < count; index += step) {
		if (!isDisabled(index)) return index
	}

	for (let index = base - step; index >= 0 && index < count; index -= step) {
		if (!isDisabled(index)) return index
	}

	return null
}

/**
 * The index that PageUp or PageDown moves to, or null when the hook does not
 * page: `paging` is off, `cols` is set, or the axis is horizontal.
 *
 * @internal
 */
function pageTarget(
	key: string,
	currentIndex: number,
	context: RovingKeyContext,
	options: MainAxisOptions,
): number | null {
	if (!options.paging || options.cols !== undefined || options.orientation === 'horizontal') {
		return null
	}

	const page = pageStep(context, currentIndex, options.itemSelector)

	return context.itemSource
		? nextEnabledPageIndex(
				key,
				currentIndex,
				context.itemSource.count,
				page,
				context.itemSource.isDisabled,
			)
		: pageIndexForKey(key, currentIndex, context.items.length, page)
}

/** What {@link handleMainAxisNav} reads besides the key and the context. @internal */
type MainAxisOptions = {
	cols: NavigationConfig['cols']
	orientation: NavigationConfig['orientation']
	focusOnEmpty: boolean
	paging: boolean
	itemSelector: string
}

/**
 * Main-axis arrow / Home / End navigation, after the focus-empty guard. With
 * `paging`, PageUp and PageDown move one page ({@link pageTarget}). A key
 * with Ctrl, Cmd, or Alt is for the browser, such as Alt+ArrowLeft for its
 * history, so it moves nothing.
 *
 * @internal
 */
function handleMainAxisNav(
	event: RovingKeyEvent,
	key: string,
	currentIndex: number,
	context: RovingKeyContext,
	options: MainAxisOptions,
): void {
	if (!context.virtual && currentIndex === -1 && !options.focusOnEmpty) return

	if (hasBrowserModifier(event)) return

	let nextIndex: number | null

	if (isPageKey(key)) nextIndex = pageTarget(key, currentIndex, context, options)
	else if (context.itemSource) {
		nextIndex = nextEnabledIndex(
			key,
			currentIndex,
			context.itemSource.count,
			options,
			context.itemSource.isDisabled,
		)
	} else nextIndex = nextIndexForKey(key, currentIndex, context.items.length, options)

	if (nextIndex === null) return

	event.preventDefault()

	moveTo(nextIndex, context)
}

/** The axis of `orientation` at this key: the value, or the result of the function. @internal */
function resolveOrientation(orientation: RovingOptions['orientation']): Orientation | undefined {
	return typeof orientation === 'function' ? orientation() : orientation
}

/**
 * Options for {@link useA11yRoving}: the item selector, the navigation axis, Tab-stop ownership, and the virtual-item source a windowed list supplies.
 *
 * @internal
 */
export type RovingOptions = Omit<NavigationConfig, 'orientation'> & {
	/**
	 * Axis for 1D navigation. Ignored when `cols` is set. A function gives the
	 * axis at each key, for a container whose axis CSS sets at each width.
	 */
	orientation?: Orientation | (() => Orientation)
	/** CSS selector for navigable items inside the container. */
	itemSelector: string
	/**
	 * Whether the hook navigates at all. When false it observes nothing, seats no
	 * tab stop, and returns a handler that ignores every key. That serves a
	 * container whose items are decorative in one of its states (an `aria-hidden`
	 * layer). There roving would seat a tab stop inside a subtree nothing reaches.
	 * @defaultValue true
	 */
	enabled?: boolean
	/**
	 * `focus` moves real DOM focus to the active item; `virtual` marks it with
	 * `data-active` while a separate input retains focus.
	 * @defaultValue 'focus'
	 */
	mode?: 'focus' | 'virtual'
	/**
	 * Focus mode: move to the first / last item even when nothing in the container has focus.
	 * @defaultValue false
	 */
	focusOnEmpty?: boolean
	/**
	 * Focus mode: hold Tab inside the widget. Tab / Shift+Tab step through the
	 * items and wrap at the ends rather than carrying focus out. For a surface
	 * the user leaves by dismissing it, such as a menu closed with `Escape` or a
	 * selection. Never for one embedded in the page's tab order.
	 * @defaultValue false
	 */
	trapTab?: boolean
	/**
	 * Focus mode: `Escape` drops focus from the item, which leaves the widget.
	 * For a toolbar whose focus shows an effect, such as a legend that
	 * emphasizes the focused entry. Never for a surface that closes on `Escape`.
	 * @defaultValue false
	 */
	escapeBlurs?: boolean
	/**
	 * PageUp and PageDown move one page of items: the items that fit in the
	 * scrollport of the items, less one. A page stops at the first and at
	 * the last item, and does not wrap. Only a vertical list pages: the hook
	 * ignores the option when `cols` is set or the axis is horizontal. For a
	 * list that scrolls, such as the options of a panel. Without it, the
	 * browser scrolls the list and the highlight stays where it was.
	 * @defaultValue false
	 */
	paging?: boolean
	/**
	 * Jump to the item whose label starts with recently typed characters
	 * (WAI-ARIA type-ahead). Off by default; enable for menus and listboxes,
	 * not for text inputs that own their own typing. Reads the accessible
	 * name of each item (`accessibleName`). A Space that goes on with the label of
	 * an item belongs to the typed text, and does not activate the item with the focus.
	 * The shortcut, the description, or the suffix after a label does not count.
	 * @defaultValue false
	 */
	typeahead?: boolean
	/**
	 * Virtual mode: mirror the highlight onto each item's `aria-selected`. Leave
	 * on when the highlight *is* the selection (command palette). Turn off when
	 * the items own `aria-selected` for a stored value (combobox). There moving
	 * the highlight only repoints `aria-activedescendant`.
	 * @defaultValue true
	 */
	manageAriaSelected?: boolean
	/**
	 * Virtual mode: key (or keys) that clicks the active item. A menu passes
	 * `['Enter', ' ']` so Space activates like Enter (APG menu pattern); a text
	 * input owner keeps the default `'Enter'` so Space still types. Pass `null`
	 * to disable. The click carries the Ctrl, Cmd, Shift, and Alt keys of the
	 * press, so Ctrl+Enter or Cmd+Enter on a link row opens a new tab.
	 * @defaultValue 'Enter'
	 */
	activationKey?: string | readonly string[] | null
	/**
	 * Focus mode: own the roving `tabIndex` so the widget is a single Tab stop.
	 * Seats `tabIndex=0` on the resting item (see `activeSelector`, else the first
	 * item) and `-1` on the rest. It keeps that invariant as the subtree mutates,
	 * and moves the `0` with focus on each arrow press. Leave off for widgets whose
	 * items already drive their own `tabIndex` (e.g. `Tab`'s `tabIndex={current?0:-1}`)
	 * or that must stay individually Tab-focusable (plain site-nav links). An
	 * item in a nearer roving container, such as a Segment in a Toolbar, keeps
	 * the Tab stop of that container. Thus the nearer container is a second stop.
	 * @defaultValue false
	 */
	manageTabIndex?: boolean
	/**
	 * Focus mode + `manageTabIndex`: selector for the item that holds the resting
	 * `tabIndex=0` on mount (e.g. `[aria-current="page"]`). Falls back to the
	 * first item when it matches nothing. After the user roves, the stop stays
	 * where they left it, until an `aria-current` attribute changes while focus
	 * is outside the container. Then the stop moves back to the match.
	 */
	activeSelector?: string
	/**
	 * Virtual mode: a `combobox`/`textbox` element that owns the listbox. When
	 * provided, the hook mirrors the active item into ARIA. It sets
	 * `aria-selected` on the item, clearing the previous one. It points the
	 * element's `aria-activedescendant` at the active item's `id` while focus
	 * stays on the input.
	 */
	activeDescendantRef?: RefObject<HTMLElement | null>
	/**
	 * Focus mode: cross-axis roving into per-item action controls (e.g. a
	 * sidebar item's prefix/suffix buttons). `rowSelector` matches the wrapper
	 * grouping an item with its actions; `actionSelector` matches the action
	 * controls. The cross arrows (Left/Right under a vertical `orientation`)
	 * move through the focused row's visible controls in DOM order, clamped at
	 * the row edges. Main-axis arrows from an action anchor at the row's item,
	 * so Up/Down reach the adjacent row. With `manageTabIndex`, the hook pins
	 * actions at `tabIndex=-1` so the widget stays a single Tab stop that
	 * always re-enters on an item. Ignored when `cols` is set.
	 */
	row?: RovingRowConfig
	/**
	 * Pluggable index-based item source for a windowed list, where options
	 * outside the rendered window never mount in the DOM (see `VirtualOptions`).
	 * While `itemSource.current` is set, arrow / Home / End / type-ahead navigate
	 * it by index, instead of querying `itemSelector`. Virtual mode also needs
	 * `activeDescendantRef`, whose element names the active row by id. A move calls `scrollToIndex` to mount the target row,
	 * then applies the highlight (virtual mode) or focuses the row (focus mode)
	 * once it renders. The hook watches for the mount, since the row doesn't
	 * render synchronously. Focus mode reads the current index from the id of
	 * the focused row. Leave unset, or leave `.current` null, for the default
	 * DOM-query source.
	 */
	itemSource?: RefObject<VirtualItemSource | null>
}

/**
 * Arrow / Home / End navigation over items inside `containerRef`, and PageUp /
 * PageDown with `paging`. Arrows wrap at both ends; with `row`, the cross arrows rove into per-row action controls.
 * Composes `nextIndexForKey` (key → index math) and `useTypeahead` with the
 * DOM choreography: focus or virtual active-state moves, single-Tab-stop
 * `tabIndex` ownership, and row cross-axis roving. Pass `itemSource` to navigate a windowed list by index instead, reaching
 * items the DOM query can't see.
 *
 * In a right-to-left container, `ArrowLeft` and `ArrowRight` swap, so each
 * one steps the same way through the reading order in both directions. The
 * hook reads the computed `direction` of the container on each press.
 *
 * An arrow, Home, or End with Ctrl, Cmd, or Alt moves nothing and stays with
 * the browser. The browser reads such a chord for its history or its page. The
 * activation key keeps its modifier keys.
 *
 * A key whose target is inside a nearer roving container, such as a Segment in
 * a Toolbar, is for that container. Thus this hook ignores it. Each live container
 * carries the `data-roving-root` mark for this rule.
 *
 * A key skips each item under an `inert` ancestor: an arrow, Home, End,
 * type-ahead, the Tab trap, and the activation key. An exiting group is inert
 * until it unmounts, so focus does not move to a row that then goes. A
 * container under an inert ancestor ignores each key. The `tabIndex` ownership
 * still reads every item. A widget can mount inside an inert layer, and its
 * Tab stop must be in place when the layer goes live.
 *
 * @returns A stable `onKeyDown` handler. In focus mode, attach it to the
 * container. In virtual mode, attach it to the element that holds the focus.
 * It reads the items from `containerRef` at each press, so the set of items can
 * change between presses. With `trapTab`, the handler takes Tab and roves the
 * items, so the focus does not go out of the container. The `tabIndex`
 * ownership (focus mode and `manageTabIndex`) runs as an effect, independent of
 * the handler. With `activeDescendantRef`, each move of the handler writes
 * `aria-activedescendant`.
 *
 * @internal
 */
export function useA11yRoving(
	containerRef: RefObject<HTMLElement | null>,
	{
		itemSelector,
		enabled = true,
		cols,
		orientation,
		mode = 'focus',
		focusOnEmpty = false,
		trapTab = false,
		escapeBlurs = false,
		paging = false,
		typeahead = false,
		activationKey = 'Enter',
		activeDescendantRef,
		manageAriaSelected = true,
		manageTabIndex = false,
		activeSelector,
		row,
		// The compiler treats a name that ends in `Ref` as a ref. The handler then
		// reads `.current` as a ref, not as a dependency of the memo.
		itemSource: itemSourceRef,
	}: RovingOptions,
) {
	// Depend on the selector strings, not the `row` object: callers pass inline
	// literals whose identity changes per render.
	const rowSelector = row?.rowSelector

	const actionSelector = row?.actionSelector

	const typeaheadMatchers = useTypeahead()

	// Marks the container while the hook navigates, so a roving container around
	// it leaves the keys of its items to it (`ownedByNearerRoving`).
	useEffect(() => {
		if (!enabled) return

		const container = containerRef.current

		if (!container) return

		container.setAttribute(ROVING_ROOT, '')

		return () => container.removeAttribute(ROVING_ROOT)
	}, [containerRef, enabled])

	// Focus-mode single-tab-stop ownership. Seats exactly one matched item at
	// `tabIndex=0` and demotes the rest to `-1`, re-running as the subtree mutates
	// (items added/removed, disabled or inert toggled, current item moved) and carrying the
	// stop to whatever item takes focus. Writes only on divergence; the observer
	// fires on its own tabindex edits.
	useEffect(() => {
		if (!enabled || mode !== 'focus' || !manageTabIndex) return

		const container = containerRef.current

		if (!container) return

		// The item that holds the stop, as this effect last seated it.
		let seated: HTMLElement | undefined

		const seat = (items: HTMLElement[], stop: HTMLElement | undefined) => {
			seated = stop

			seatTabStop(items, stop)
		}

		// When `aria-current` changes while focus is outside the container, the
		// stop moves to the new match, also from a stop where the user roved. The
		// stop does not rest on an item that an `inert` in the container holds:
		// Tab skips that item, so a stop there takes the container out of the Tab
		// order.
		const normalize = (records?: MutationRecord[]) => {
			const items = ownItems(queryItems(container, itemSelector), container)

			const live = liveItems(container, items)

			// Row actions never hold the resting stop, but cross-axis arrows reach them.
			if (actionSelector) seatTabStop(queryItems(container, actionSelector), undefined)

			if (!live.length) return

			const followCurrent =
				!!records?.some((record) => record.attributeName === 'aria-current') &&
				!container.contains(container.ownerDocument.activeElement)

			seat(items, resolveRestingStop(live, activeSelector, followCurrent, seated))
		}

		normalize()

		// Carry the resting stop to any item that takes focus by click or script;
		// arrow roving already seats it in `moveTo`. `focusin` bubbles where `focus`
		// doesn't; one container listener covers every item.
		const onFocusIn = (event: FocusEvent) => {
			const items = ownItems(queryItems(container, itemSelector), container)

			const stop =
				items.find((item) => item === event.target) ?? rowAnchor(event.target, items, rowSelector)

			if (stop) seat(items, stop)
		}

		container.addEventListener('focusin', onFocusIn)

		const observer = new MutationObserver(normalize)

		observer.observe(container, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['tabindex', 'disabled', 'aria-current', 'inert'],
		})

		return () => {
			container.removeEventListener('focusin', onFocusIn)

			observer.disconnect()
		}
	}, [
		containerRef,
		itemSelector,
		enabled,
		mode,
		manageTabIndex,
		activeSelector,
		rowSelector,
		actionSelector,
	])

	// A Space in a typed name, as in "new f" for "New folder". The item with the
	// focus activates on Space in its own key handler, before the key gets to the
	// container. Thus the hook reads Space on its way down, and stops it only when a
	// label goes on with it.
	const handleTypedSpace = useEffectEvent((event: KeyboardEvent) => {
		if (event.key !== ' ' || hasBrowserModifier(event)) return

		const container = containerRef.current

		if (!(event.target instanceof Node) || !container?.contains(event.target)) return

		if (!takesKey(enabled, event.target, container)) return

		const resolved = resolveContext(container, itemSelector, mode, {
			itemSource: itemSourceRef?.current ?? null,
			manageTabIndex,
			activeDescendantRef,
			manageAriaSelected,
		})

		if (!resolved) return

		if (jumpToTyped(event, resolved.context, resolved.currentIndex, typeaheadMatchers)) {
			event.stopPropagation()
		}
	})

	useEffect(() => {
		if (!enabled || !typeahead) return

		// The container can mount after this effect, as in the sheet of a menu. Thus
		// the listener is on the document, and it finds the container at each key.
		const doc = containerRef.current?.ownerDocument ?? document

		const onKeyDown = (event: KeyboardEvent) => handleTypedSpace(event)

		doc.addEventListener('keydown', onKeyDown, true)

		return () => doc.removeEventListener('keydown', onKeyDown, true)
	}, [containerRef, enabled, typeahead])

	return useCallback(
		(event: RovingKeyEvent) => {
			if (!takesKey(enabled, event.target, containerRef.current)) return

			if (handleEscapeBlur(event, containerRef.current, escapeBlurs, mode)) return

			const resolved = resolveContext(containerRef.current, itemSelector, mode, {
				itemSource: itemSourceRef?.current ?? null,
				manageTabIndex,
				activeDescendantRef,
				manageAriaSelected,
			})

			if (!resolved) return

			const { context, active, currentIndex } = resolved

			const axis = resolveOrientation(orientation)

			// A horizontal arrow steps in the reading order of the container, so it
			// mirrors in a right-to-left layout. Every arrow path below reads `key`.
			const key = logicalArrowKey(event.key, context.container)

			const rowResult = processRowContext(event, key, context.container, active, currentIndex, {
				items: context.items,
				itemSelector,
				actionSelector,
				rowSelector,
				orientation: axis,
				cols,
				virtual: context.virtual,
			})

			if (rowResult.handled) return

			if (handleTabTrap(event, context, rowResult.currentIndex, trapTab)) return

			if (handleActivationKey(event, context, rowResult.currentIndex, activationKey)) return

			if (handleTypeahead(event, context, rowResult.currentIndex, typeaheadMatchers, typeahead))
				return

			handleMainAxisNav(event, key, rowResult.currentIndex, context, {
				cols,
				orientation: axis,
				focusOnEmpty,
				paging,
				itemSelector,
			})
		},
		[
			containerRef,
			itemSelector,
			mode,
			cols,
			orientation,
			focusOnEmpty,
			trapTab,
			escapeBlurs,
			paging,
			typeahead,
			activationKey,
			activeDescendantRef,
			enabled,
			manageAriaSelected,
			manageTabIndex,
			rowSelector,
			actionSelector,
			typeaheadMatchers,
			itemSourceRef,
		],
	)
}
