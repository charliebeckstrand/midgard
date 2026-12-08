'use client'

import type { ComponentProps } from 'react'
import { useId, useMemo, useState } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { CurrentRoot } from '../../primitives/current/current-root'
import type { scale } from '../../recipes/kata/tabs'
import { k } from '../../recipes/kata/tabs'
import { Box } from '../../structure/box'
import type { TabsOrientation, TabsVariant } from './context'
import { TabsActivationContext, TabsContext, useTabsActivation } from './context'
import { createTabsPanels } from './use-tabs-panels'

/** Props for {@link Tabs}: selection state, the `variant`/`orientation` context broadcast to its list and panels, and the `size` scope, plus native `<div>` attributes (less `defaultValue`). */
export type TabsProps = Omit<ComponentProps<'div'>, 'defaultValue'> & {
	/**
	 * The `value` of the current tab, for a controlled group. Set `null` to keep
	 * the group controlled with no tab current.
	 */
	value?: string | null
	/** The `value` of the initial current tab, for an uncontrolled group. */
	defaultValue?: string
	/** Fires when the user selects a tab, with the `value` of that tab. */
	onValueChange?: (value: string | null) => void
	/**
	 * The look of the group: underlined `tab` triggers or a segmented control.
	 * @defaultValue 'tab'
	 */
	variant?: TabsVariant
	/**
	 * Tab-list flow axis; the `segment` variant forces `horizontal`.
	 * @defaultValue 'horizontal'
	 */
	orientation?: TabsOrientation
	/**
	 * The density step of the tab text and the tab padding. Omit it to take the
	 * step of the nearest density scope. A step makes the group a density scope.
	 */
	size?: ScaleStep<typeof scale>
}

/**
 * A set of tabs, each with its own panel. It holds the selection state and the
 * `variant` and `orientation` context of its list and panels. Controlled or
 * uncontrolled via `value`/`defaultValue`; the `segment` variant forces
 * horizontal orientation. An explicit `size` makes the group a density scope.
 *
 * A `Segment` with `automatic` activation picks a value, as a group of native
 * radios does. Its list is a `radiogroup`, each item is a `radio` with
 * `aria-checked`, and an arrow key moves the focus and selects the item. Each
 * other group, a `Tabs` with the `segment` variant too, has the tab roles. The
 * props decide the roles, so the server and the client render the same roles.
 */
export function Tabs({
	value,
	defaultValue,
	onValueChange,
	variant = 'tab',
	orientation = 'horizontal',
	size,
	className,
	children,
	...props
}: TabsProps) {
	const activation = useTabsActivation()

	// Vertical only applies to the 'tab' variant; segment is always horizontal.
	const resolvedOrientation: TabsOrientation = variant === 'segment' ? 'horizontal' : orientation

	const baseId = useId()

	// The registered panels. A store, so a registration after the mount does not
	// change the context value (`use-tabs-panels.ts`).
	const [panels] = useState(createTabsPanels)

	// A Segment with automatic activation picks a value, as a set of radios
	// does. An arrow key selects a radio, so manual activation keeps the tab
	// roles.
	const choice = activation === 'automatic'

	const tabsContext = useMemo(
		() => ({ variant, orientation: resolvedOrientation, baseId, panels, choice }),
		[variant, resolvedOrientation, baseId, panels, choice],
	)

	return (
		<CurrentRoot value={value} defaultValue={defaultValue} onValueChange={onValueChange}>
			<TabsContext value={tabsContext}>
				<Box
					data-slot="tab-group"
					// A control in a panel can pick the current tab, so the mark travels on it.
					data-mark-group=""
					data-orientation={resolvedOrientation}
					density={size}
					className={cn(k({ orientation: resolvedOrientation }).base, className)}
					{...props}
				>
					{/* The activation of a Segment is for its own group only. */}
					<TabsActivationContext value="manual">{children}</TabsActivationContext>
				</Box>
			</TabsContext>
		</CurrentRoot>
	)
}
