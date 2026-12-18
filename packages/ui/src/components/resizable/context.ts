'use client'

import { createContext } from '../../core/create-context'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import type { TouchAxisStart } from '../../primitives/touch/use-touch-axis'
import type { Orientation } from '../../types/orientation'
import type { PanelConfig, ResizableDrag } from './types'

type ResizableContextValue = {
	orientation: Orientation
	dragging: number | null
	sizes: number[]
	panelConfigs: PanelConfig[]
	/** Starts the drag of a handle at a point, and returns its steps, or `null` for a refused press. */
	startDrag: (handleIndex: number, point: AxisPoint, kind: TouchAxisStart) => ResizableDrag | null
	resize: (handleIndex: number, delta: number) => void
	/** Moves a handle back to where the default sizes of its two panels put it. */
	reset: (handleIndex: number) => void
	/** Gives the id of the panel at an index, so a handle can name the panel that it sizes in `aria-controls`. */
	panelId: (panelIndex: number) => string
}

/**
 * Group-level context: orientation, live sizes, panel constraints, and the
 * drag/resize actions shared with descendant handles and panels. The value is
 * `null` outside a group, so a panel can render alone.
 *
 * @internal
 */
export const [ResizableContext, useOptionalResizable] = createContext<ResizableContextValue | null>(
	'Resizable',
	{ default: null },
)

/**
 * Reads the group context. Throws outside a {@link ResizableGroup}, because a
 * handle has no function without a group.
 *
 * @internal
 */
export function useResizable(): ResizableContextValue {
	const context = useOptionalResizable()

	if (!context) throw new Error('ResizableHandle must be used within <ResizableGroup>')

	return context
}

type ResizableIndexContextValue = {
	panelIndex?: number
	handleIndex?: number
}

/**
 * Per-child position context: the panel or handle index assigned by
 * {@link ResizableGroup}. Defaults to an empty object outside a group.
 *
 * @internal
 */
export const [ResizableIndexContext, useResizableIndex] = createContext<ResizableIndexContextValue>(
	'ResizableIndex',
	{ default: {} },
)
