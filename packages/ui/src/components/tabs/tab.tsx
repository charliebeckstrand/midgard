'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import type { A11yDisclosure } from '../../hooks/a11y/use-a11y-disclosure'
import { useA11yDisclosure } from '../../hooks/a11y/use-a11y-disclosure'
import { useInitialTarget } from '../../hooks/use-initial-target'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useCurrentItem } from '../../primitives/current/use-current'
import { Mark } from '../../primitives/mark'
import { useMarkLabel } from '../../primitives/mark/context'
import { useMarkPress } from '../../primitives/mark/use-mark-press'
import { HeadlessProvider } from '../../providers/headless'
import { k } from '../../recipes/kata/tabs'
import { Button } from '../button'
import type { TooltipProp } from '../tooltip/tooltip-prop'
import { useTabsContext } from './context'
import { useTabSelectScroll } from './use-tab-select-scroll'
import { useTabsPanels } from './use-tabs-panels'

/** Props for {@link Tab}. Selects via `value` (uncontrolled, against the Tabs root) or `current` (controlled); forwards the remaining `<button>` surface. */
export type TabProps = {
	/** The key of the tab. The tab is current when it matches the `value` of the {@link Tabs} root, and a click selects it. */
	value?: string
	/**
	 * Marks the tab as current and overrides the match against the root `value`.
	 *
	 * @defaultValue `false`, or `true` when the `value` matches the `value` of the {@link Tabs} root.
	 */
	current?: boolean
	/**
	 * Links this tab to a panel the consumer renders itself, via `aria-controls`
	 * (`${id}-panel`). Leave it unset to auto-wire a `<TabContent value>`.
	 */
	id?: string
	/**
	 * Fills the available cross-axis space (equal-width tabs).
	 * @defaultValue false
	 */
	stretch?: boolean
	/**
	 * Disables the tab, so that it cannot be selected.
	 * @defaultValue false
	 */
	disabled?: boolean
	/**
	 * Locks the tab in a locked Control scope, such as a `Form` while a submit
	 * runs. A locked tab is `aria-disabled`, cancels its click, and stays in the
	 * tab order. Set it on a tab that writes a value, such as the AND/OR
	 * `SegmentItem` of a query group. A tab that only shows a panel stays
	 * live.
	 * @defaultValue false
	 */
	lockable?: boolean
	/**
	 * Fires when the user first signals intent to open an inactive tab, with
	 * the tab's `value`. Intent is the pointer entering its trigger, or the
	 * trigger taking focus. The moment to warm what the panel will need: prefetch
	 * its data (a `queryClient.prefetchQuery`, a route fetch) so the panel is
	 * ready by the click. Latched to fire at most once per tab, skipped for the
	 * active tab and a `disabled` one. It runs after any `onPointerEnter` /
	 * `onFocus` a caller also passes. The callback owns the work: the tab stays agnostic to what loads.
	 *
	 * @remarks
	 * A `mount` policy on `TabContents` covers only half of this. A held panel
	 * rests in a hidden `<Activity>`, which renders its children. Render-phase
	 * work therefore warms for free: a `lazy()` chunk resolves, a `use()`d promise
	 * starts.
	 * A hidden Activity mounts no effects, so effect-driven work does not: a
	 * `useQuery` inside a held panel still waits to be shown. `onPreload` is what
	 * warms that half, under every mount policy.
	 */
	onPreload?: (value: string | undefined) => void
} & TooltipProp &
	Omit<ComponentProps<'button'>, 'id' | 'value' | 'color'>

/**
 * Resolves the tab/panel id pair of the tab: the auto-wired pair, or the pair
 * from an explicit `id`. An explicit-id panel stays mounted, so the tab always
 * names it. An auto-wired tab names its panel only while the disclosure finds
 * the panel present.
 *
 * @internal
 */
function resolveIds(options: {
	id: string | undefined
	value: string | undefined
	baseId: string | undefined
	disclosure: A11yDisclosure
}): { tabId: string | undefined; controlsId: string | undefined } {
	if (options.id !== undefined) return { tabId: options.id, controlsId: `${options.id}-panel` }

	if (options.value === undefined || options.baseId === undefined) {
		return { tabId: undefined, controlsId: undefined }
	}

	return {
		tabId: options.disclosure.triggerId,
		controlsId: options.disclosure.triggerProps['aria-controls'],
	}
}

/**
 * Single tab trigger: a headless `<Button>` carrying `role="tab"` (or
 * `role="radio"` with `aria-checked` in a group that picks a value), roving
 * `tabIndex`, and a `<Mark>` while selected. Its padding and text
 * follow the nearest density scope. In the `tab` variant it
 * auto-wires `aria-controls` to its `<TabContent>` via the Tabs base id +
 * `value`. A `segment` tab does the same while the group renders a
 * `<TabContents>`, because a segmented control often has no panels. Clicking
 * sets the enclosing selection state. The tab that is current at its mount is
 * the initial scroll target of the viewport of the list
 * (`scroll-initial-target`), so the first layout puts it in view.
 */
export function Tab({
	value,
	current: currentProp,
	id,
	stretch = false,
	disabled,
	lockable = false,
	onPreload,
	className,
	children,
	onClick,
	onPointerEnter,
	onFocus,
	ref: consumerRef,
	...props
}: TabProps) {
	// The tab reads its own value, so a switch renders only the tab that stops
	// being current and the tab that becomes current.
	const item = useCurrentItem(value)

	const tabsContext = useTabsContext()

	// Destructured: the compiler reads a property of a result that holds a ref as
	// a ref read.
	const { ref: indicatorRef, tapHandlers } = useMarkPress()

	const isSegment = tabsContext?.variant === 'segment'

	// The registered panels, from the store of the group.
	const { panelsMounted, panelsPresent } = useTabsPanels()

	// An item of a group that picks a value is a radio.
	const choice = tabsContext?.choice ?? false

	const orientation = tabsContext?.orientation ?? 'horizontal'

	const current = currentProp ?? item.current

	// Auto panels unmount when inactive unless an all-mounted TabContents or a
	// TabContent outside a TabContents keeps them mounted (registered with the
	// Tabs); then every tab references its panel. A segmented control often has
	// no panels, so a segment tab also waits for a registered panel.
	const panelMounted = current || panelsMounted

	const panelsExpected = !isSegment || panelsPresent

	// Derives a matched tab/panel id pair from the Tabs base id + value,
	// auto-wiring <TabContent value>. An explicit `id` prop overrides this to
	// link a panel the consumer renders.
	const disclosure = useA11yDisclosure({
		id: tabsContext?.baseId,
		key: value,
		present: panelMounted && panelsExpected,
	})

	const { tabId, controlsId } = resolveIds({
		id,
		value,
		baseId: tabsContext?.baseId,
		disclosure,
	})

	// Selection is the activation a tab exists to perform, so a consumer's
	// preventDefault() does not cancel it (CONVENTIONS.md §3.9).
	const handleClick = composeEventHandlers(
		onClick,
		() => {
			if (value !== undefined) {
				item.onValueChange?.(value)
			}
		},
		{ checkForDefaultPrevented: false },
	)

	// Warm intent: the first hover or focus on an inactive, enabled tab fires
	// `onPreload` once (latched), so a caller can prefetch what the panel needs
	// before it opens. The active tab is already visited; a disabled one can't be.
	const preloaded = useRef(false)

	// The latch is a ref, so the handler reads it through a stable event and not
	// during render.
	const preload = useStableEvent(() => {
		if (preloaded.current || current || disabled) return

		preloaded.current = true

		onPreload?.(value)
	})

	// The preload is side behavior, so a consumer's preventDefault() skips it.
	const handlePointerEnter = composeEventHandlers(onPointerEnter, preload)

	const handleFocus = composeEventHandlers(onFocus, preload)

	// A selection that does not move focus scrolls the tab into the viewport of
	// the list.
	const selectScrollRef = useTabSelectScroll(current, orientation)

	const setTab = useComposedRefs(selectScrollRef, consumerRef)

	// The tab that is current at the mount is the initial scroll target of the
	// viewport, so the first layout puts it in view.
	const initialTarget = useInitialTarget(current)

	const slots = k({ orientation, stretch })

	const markLabel = useMarkLabel(current)

	return (
		<span className={slots.wrapper} {...tapHandlers}>
			<HeadlessProvider>
				<Button
					// A tab that only shows a panel changes no value, so a locked scope,
					// such as a submitting form, leaves it live unless the tab asks.
					lockable={lockable}
					// Forwards the full button surface (aria-label, data-testid,
					// onBlur, title, …); the tab wiring below wins over any
					// colliding consumer prop. A caller's onPointerEnter / onFocus
					// are composed (run first) rather than forwarded, so the preload
					// intent can chain onto them.
					{...props}
					ref={setTab}
					data-slot="tab"
					data-current={dataAttr(current)}
					// A segment item is the label under the wash of its mark, so its ink
					// splits at the edge of the mark while it travels. The underline of a
					// tab is not over its label.
					{...(isSegment ? markLabel : undefined)}
					data-initial-target={dataAttr(initialTarget)}
					role={choice ? 'radio' : 'tab'}
					id={tabId}
					aria-selected={choice ? undefined : current}
					aria-checked={choice ? current : undefined}
					aria-controls={controlsId}
					tabIndex={current ? 0 : -1}
					disabled={disabled}
					type="button"
					className={cn(slots.trigger, isSegment ? k.segment.item : slots.tab, className)}
					onClick={handleClick}
					onPointerEnter={handlePointerEnter}
					onFocus={handleFocus}
				>
					{children}
				</Button>
			</HeadlessProvider>
			{current && (
				<Mark
					ref={indicatorRef}
					className={cn(isSegment ? k.segment.indicator : slots.indicator)}
				/>
			)}
		</span>
	)
}
