'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { Fragment, useCallback, useId, useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/resizable'
import type { Orientation } from '../../types/orientation'
import { flattenFragments, isElementOfType } from '../../utilities/children'
import { ResizableContext, ResizableIndexContext } from './context'
import { ResizableHandle } from './resizable-handle'
import { DEFAULT_PANEL_SIZE, ResizablePanel } from './resizable-panel'
import type { PanelConfig } from './types'
import { useResizablePanel } from './use-resizable-panel'

/**
 * Props for {@link ResizableGroup}: layout `orientation`, a size-change callback,
 * and the drag bracket. The root `<div>` takes the rest.
 */
export type ResizableGroupProps = ComponentProps<'div'> & {
	/**
	 * The layout axis: `horizontal` puts the panels in a row, and `vertical` puts
	 * them in a column.
	 * @defaultValue 'horizontal'
	 */
	orientation?: Orientation
	/**
	 * Fires when a resize changes the sizes, with the panel sizes (percentages summing to 100).
	 * A step or a reset that changes no size does not fire it.
	 */
	onSizesChange?: (sizes: number[]) => void
	/**
	 * Fires when a pointer drag-resize begins, with the index of the handle. Pair with
	 * {@link ResizableGroupProps.onResizeEnd} to bracket the drag. A mouse begins the
	 * drag with its press. A finger or a pen begins it only when it moves along the
	 * axis of the group past the slop of a tap, so a tap or a swipe along the other
	 * axis, which scrolls the page, fires neither callback.
	 *
	 * `onSizesChange` reports the sizes but not the gesture, and it fires once per
	 * frame for the whole drag. It therefore cannot say when to persist, nor when
	 * to hold something expensive down. A keyboard nudge and a double-click reset have
	 * no drag lifecycle. They commit straight through `onSizesChange`, so they fire
	 * neither of these. The two mouse presses of a double-click each start and end a drag
	 * before the reset, so the reset comes after the last `onResizeEnd`. A consumer
	 * that persists from `onResizeEnd` must also persist a reset from `onSizesChange`.
	 */
	onResizeStart?: (handleIndex: number) => void
	/**
	 * Fires when a pointer drag-resize ends, with the index of the handle: the pointer lifted,
	 * or the gesture was canceled. A change of the `orientation` of the group keeps the last
	 * sizes until the end. The press, the move, or the lift of a different pointer does
	 * not start a drag or end this one. Exactly one end follows each start.
	 *
	 * The settled sizes have already flowed through `onSizesChange`; this only marks the
	 * drag's conclusion: the point to persist from, or to release whatever
	 * `onResizeStart` held.
	 */
	onResizeEnd?: (handleIndex: number) => void
}

/**
 * Container for a row or column of {@link ResizablePanel}s separated by
 * {@link ResizableHandle}s. Reads each panel's size constraints from its props,
 * tracks live sizes, and supplies drag/resize actions and per-child index to
 * descendants via context. A panel or a handle in a Fragment counts as a direct
 * child.
 *
 * @remarks A change to the set of panels resets the sizes to the panel
 * defaults. The panel keys name the set. A panel that replaces another at the
 * same position therefore needs a `key` of its own.
 */
export function ResizableGroup({
	orientation = 'horizontal',
	onSizesChange,
	onResizeStart,
	onResizeEnd,
	ref,
	className,
	children,
	...props
}: ResizableGroupProps) {
	const groupRef = useRef<HTMLDivElement>(null)

	const composedRef = useComposedRefs(groupRef, ref)

	const flat = useMemo(() => flattenFragments(children), [children])

	const panelConfigs = useMemo<PanelConfig[]>(
		() =>
			flat.flatMap(({ node, key }) =>
				isElementOfType(node, ResizablePanel)
					? [
							{
								key,
								defaultSize: node.props.defaultSize ?? DEFAULT_PANEL_SIZE,
								minSize: node.props.minSize ?? 0,
								maxSize: node.props.maxSize ?? 100,
							},
						]
					: [],
			),
		[flat],
	)

	const { sizes, dragging, startDrag, resize, reset } = useResizablePanel({
		groupRef,
		orientation,
		panelConfigs,
		onSizesChange,
		onResizeStart,
		onResizeEnd,
	})

	const baseId = useId()

	// Each panel takes an id from its index, so the handle after it can name it.
	const panelId = useCallback((panelIndex: number) => `${baseId}-panel-${panelIndex}`, [baseId])

	// Wraps each panel/handle in an index provider; context carries its position.
	const wrapped = useMemo(() => {
		const next = { panel: 0, handle: 0 }

		return flat.map(({ node, key }) => {
			if (isElementOfType(node, ResizablePanel)) {
				const index = next.panel

				next.panel += 1

				return (
					<ResizableIndexContext key={key} value={{ panelIndex: index }}>
						{node}
					</ResizableIndexContext>
				)
			}

			if (isElementOfType(node, ResizableHandle)) {
				const index = next.handle

				next.handle += 1

				return (
					<ResizableIndexContext key={key} value={{ handleIndex: index }}>
						{node}
					</ResizableIndexContext>
				)
			}

			return <Fragment key={key}>{node}</Fragment>
		})
	}, [flat])

	const contextValue = useMemo(
		() => ({ orientation, dragging, sizes, panelConfigs, startDrag, resize, reset, panelId }),
		[orientation, dragging, sizes, panelConfigs, startDrag, resize, reset, panelId],
	)

	return (
		<ResizableContext value={contextValue}>
			<div
				data-slot="resizable-group"
				{...props}
				ref={composedRef}
				data-orientation={orientation}
				className={cn(k({ orientation }).base, className)}
			>
				{wrapped}
			</div>
		</ResizableContext>
	)
}
