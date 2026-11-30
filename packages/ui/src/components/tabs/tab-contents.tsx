'use client'

import { useComposedRefs } from 'motion/react'
import { type ComponentProps, useEffect, useState } from 'react'
import { cn } from '../../core/cn'
import { useA11yDisclosure } from '../../hooks/a11y/use-a11y-disclosure'
import { STILL_CURRENT_CONTENTS, useCurrentContents } from '../../primitives/current/context'
import { CurrentContent } from '../../primitives/current/current-content'
import { CurrentContents } from '../../primitives/current/current-contents'
import { k } from '../../recipes/kata/tabs'
import { useTabsContext } from './context'
import { useTabPanelTabIndex } from './use-tab-panel-tab-index'

/** Props for {@link TabContents}; the `tab`-slotted `CurrentContents` surface. */
export type TabContentsProps = Omit<ComponentProps<typeof CurrentContents>, 'slotPrefix'>
/** Props for {@link TabContent}; the `tab`-slotted `CurrentContent` surface. */
export type TabContentProps = Omit<
	ComponentProps<typeof CurrentContent>,
	'slotPrefix' | 'data-slot'
> & {
	/**
	 * Panel slot identifier. Set it to rename the anchor.
	 *
	 * @defaultValue 'tab-content'
	 */
	'data-slot'?: string
}

/**
 * Container that swaps `<TabContent>` panels by active value. Its `mount` policy
 * decides whether inactive panels stay mounted, mount lazily on first
 * activation, or unmount. Only when every inactive panel is guaranteed mounted
 * (`mount="always"`) does the container register that with the Tabs context so
 * every tab keeps its `aria-controls`.
 *
 * @remarks
 * `mount` defaults to `"active"`: only the active panel is mounted, so
 * switching unmounts the outgoing panel and resets its state. Under an
 * animation the unmount waits for the panel's exit. `animate` sets the switch:
 * `'fade'` (the default) fades the outgoing panel out and the incoming panel
 * in, `'slide'` slides the two panels side by side toward the side of the
 * incoming tab, and `false` swaps them at once. Both animations also animate
 * the container height across the swap.
 * Set `mount` to hold inactive panels: `mount="lazy"` defers never-visited
 * panels, and `mount="always"` keeps them all mounted. Held panels rest in
 * `<Activity mode="hidden">` (state preserved, effects paused); under an
 * animation they wake for it and rest again once it lands.
 *
 * A held panel still renders, so holding warms render-phase work: a `lazy()`
 * chunk, a `use()`d promise. It mounts no effects, so it does not warm
 * effect-driven work; a `useQuery` in a held panel waits to be shown. Pair a
 * mount policy with `Tab`'s `onPreload` to warm that half.
 *
 * Put each `<TabContent>` directly in the container, with no element between
 * them. The outgoing panel takes the position of the container while it exits.
 *
 * In a vertical group the container fills the width beside the list. The width
 * then stays the same across a switch.
 */
export function TabContents({ mount, className, ...props }: TabContentsProps) {
	const tabsContext = useTabsContext()

	const registerMountedPanels = tabsContext?.panels.registerMounted

	// `aria-controls` on an inactive tab only resolves when its panel is in the
	// DOM, which is guaranteed only when every inactive panel is held: mount
	// `always`. Register that with the Tabs; `lazy`/`active` leave an
	// inactive tab without the reference until (or unless) its panel mounts.
	const allMounted = mount === 'always'

	useEffect(() => {
		if (!allMounted) return

		return registerMountedPanels?.()
	}, [allMounted, registerMountedPanels])

	const registerPanels = tabsContext?.panels.register

	// A segment tab references its panel only while the group has panels.
	useEffect(() => registerPanels?.(), [registerPanels])

	return (
		<CurrentContents
			slotPrefix="tab"
			mount={mount}
			className={cn(k({ orientation: tabsContext?.orientation }).contents, className)}
			{...props}
		/>
	)
}

/**
 * Idiomatic tab panel; renders when its `value` matches the active tab. Inside
 * `<Tabs>` it auto-wires `role="tabpanel"`, `aria-labelledby` to the matching
 * tab, and a computed `tabIndex` (`0` when the panel has no focusable child,
 * per APG). It pairs with its `Tab` via the Tabs base id + value, under the
 * `tab` and the `segment` variant alike, with or without a `TabContents`. A
 * panel outside a `TabContents` is always mounted, so every tab points at it.
 * A content-only panel that becomes tab-focusable signals focus with the
 * design-system blue ring rather than the browser default.
 */
export function TabContent({ value, className, ref: consumerRef, ...props }: TabContentProps) {
	const tabsContext = useTabsContext()

	const { panelProps } = useA11yDisclosure({ id: tabsContext?.baseId, key: value })

	const auto = value !== undefined && tabsContext?.baseId !== undefined

	// Outside a container the panel reads the still state, which is never
	// unmounted. Such a panel registers its own presence, so its tab keeps
	// `aria-controls`; inside a `TabContents` the container registers.
	const bare = useCurrentContents() === STILL_CURRENT_CONTENTS

	const registers = auto && bare

	const registerMountedPanels = tabsContext?.panels.registerMounted

	const registerPanels = tabsContext?.panels.register

	useEffect(() => {
		if (!registers) return

		const releaseMounted = registerMountedPanels?.()

		const releasePanels = registerPanels?.()

		return () => {
			releaseMounted?.()

			releasePanels?.()
		}
	}, [registers, registerMountedPanels, registerPanels])

	// State, not a ref: the probe re-measures on the node React attaches, which
	// a `mount` policy that swaps panels in and out recreates.
	const [panel, setPanel] = useState<HTMLDivElement | null>(null)

	// `0` only when the panel has no focusable child (APG).
	const tabIndex = useTabPanelTabIndex(panel)

	// A consumer ref joins the probe ref instead of replacing it (CONVENTIONS.md §3.9).
	const composedRef = useComposedRefs(setPanel, consumerRef)

	return (
		<CurrentContent
			ref={composedRef}
			slotPrefix="tab"
			value={value}
			className={cn(k().panel, className)}
			// Consumer props spread first; the panel's identity and its APG focus
			// stop below take precedence, because the matching Tab points at these ids.
			{...props}
			{...(auto && { ...panelProps, role: 'tabpanel', tabIndex })}
		/>
	)
}
