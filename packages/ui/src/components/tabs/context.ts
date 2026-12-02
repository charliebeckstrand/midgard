'use client'

import { createContext } from '../../core/create-context'
import type { Orientation } from '../../types/orientation'
import type { TabsPanels } from './use-tabs-panels'

/** Visual treatment of a tab group: underlined `tab` triggers or a segmented control. */
export type TabsVariant = 'tab' | 'segment'
/** Tab-list flow axis; the `segment` variant is always horizontal. */
export type TabsOrientation = Orientation

type TabsContextValue = {
	variant: TabsVariant
	orientation: TabsOrientation
	/** Base id a `Tab` and its `TabContent` derive a matched id pair from, keyed by `value`. */
	baseId: string
	/**
	 * The registered panels of the group. A store and not a context value,
	 * because the counts change after the mount ({@link TabsPanels}).
	 */
	panels: TabsPanels
	/**
	 * Whether the group picks a value, as a set of radios does: a `Segment` with
	 * `automatic` activation. Its list is then a `radiogroup` of `radio` items.
	 * The props decide it, so the server and the client render the same roles.
	 */
	choice: boolean
}

export const [TabsContext, useTabsContext] = createContext<TabsContextValue | undefined>('Tabs', {
	default: undefined,
})

/**
 * How a group selects an item. `Segment` gives it from its `activation` prop,
 * and each `Tabs` reads it. A `Tabs` with no `Segment` has `manual` activation,
 * as a tab group with panels does. A `Tabs` gives `manual` to its children, so
 * a group inside an automatic `Segment` does not take it.
 */
export const [TabsActivationContext, useTabsActivation] = createContext<'automatic' | 'manual'>(
	'TabsActivation',
	{ default: 'manual' },
)
