'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { Splitter } from '../../primitives/splitter/splitter'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { k } from '../../recipes/kata/resizable'
import { useResizable, useResizableIndex } from './context'
import type { ResizableDrag } from './types'
import { pairRange } from './use-resizable-panel'

const messages = defineMessages({
	label: {
		id: 'ui.resizable.label',
		defaultMessage: 'Resize',
		description:
			'The name of the bar between two panels that changes their sizes, by a drag or by the arrow keys.',
	},
})

/**
 * Props for {@link ResizableHandle}: an optional accessible name. The root
 * `<hr>` takes the rest. The handle draws its own grip, and keeps its own
 * `role` and `tabIndex`.
 */
export type ResizableHandleProps = Omit<ComponentProps<'hr'>, 'children' | 'role' | 'tabIndex'> & {
	/**
	 * Accessible name; distinguishes multiple handles ("Resize sidebar").
	 * @defaultValue `'Resize'`, in the language of the reader.
	 */
	'aria-label'?: string
}

/** The drag is the activation of the handle, so a consumer cannot cancel it. @internal */
const alwaysPress = { checkForDefaultPrevented: false }

/** How far one arrow press moves the handle, in percent of the group. @internal */
const STEP = 5

/** How far a Shift+arrow, PageUp, or PageDown press moves the handle, in percent of the group. @internal */
const PAGE_STEP = 10

/**
 * Draggable divider between two {@link ResizablePanel}s. Renders a focusable
 * `<hr>`, a separator whose `aria-orientation` is perpendicular to the group
 * axis. A drag or the arrow keys adjust the adjacent panel within its min and
 * max bounds. Shift+arrow, PageUp, and PageDown take a larger step: PageUp
 * grows the panel before the handle, and PageDown shrinks it. Home/End reach
 * the extremes. A key
 * with Ctrl, Meta, or Alt is for the browser, so it keeps its default.
 * Escape during a drag cancels it, and puts back the sizes of its start, as a
 * canceled pointer does.
 * A double-click moves the handle back to where the default sizes of its two
 * panels put it, so two panels of `defaultSize={50}` go back to half each. A
 * double-click whose second press dragged keeps the drag. In a
 * right-to-left group the panels start on the right, so the horizontal arrows
 * and the drag mirror: ArrowLeft and a move to the left grow the panel before
 * the handle. `aria-valuemin` and `aria-valuemax` give the range that this
 * panel can reach while both panels keep their bounds. `aria-controls` names
 * the panel before the handle, which is the primary pane of the APG window
 * splitter.
 */
export function ResizableHandle({
	ref,
	'aria-label': ariaLabel,
	className,
	onPointerDown,
	onPointerMove,
	onPointerUp,
	onPointerCancel,
	onLostPointerCapture,
	onKeyDown,
	onDoubleClick,
	...props
}: ResizableHandleProps) {
	const intl = useIntl()

	const { orientation, dragging, sizes, panelConfigs, startDrag, resize, reset, panelId } =
		useResizable()
	const { handleIndex = 0 } = useResizableIndex()

	// The range is where the left panel can go while both panels of the pair
	// keep their bounds, so each end is one that the handle can reach.
	const range = pairRange(sizes, handleIndex, panelConfigs)

	const panelSize = sizes[handleIndex] ?? 0

	const isHorizontal = orientation === 'horizontal'

	const isDragging = dragging === handleIndex

	// The steps of the drag of this handle, from its start to its end.
	const drag = useRef<ResizableDrag | null>(null)

	// A mouse drags from its press, and a finger or a pen from its first move along
	// the axis of the group. A tap moves nothing. A cancel, such as Escape, puts
	// back the sizes of the start.
	const { ref: holdRef, ...press } = useTouchAxis({
		orientation,
		disabled: false,
		cursor: isHorizontal ? 'col-resize' : 'row-resize',
		coalesce: true,
		onStart: (point, start) => {
			drag.current = startDrag(handleIndex, point, start)

			return drag.current !== null
		},
		onMove: (point) => drag.current?.move(point),
		onCancel: () => drag.current?.cancel(),
		onEnd: () => {
			drag.current?.end()

			drag.current = null
		},
	})

	// A finger that drags the handle holds the page still.
	const setRef = useComposedRefs(ref, holdRef)

	return (
		<Splitter
			{...props}
			ref={setRef}
			label={ariaLabel ?? intl.formatMessage(messages.label)}
			// A separator's orientation is its own, not the group's flex axis: the
			// handle between side-by-side panels is a vertical bar.
			orientation={isHorizontal ? 'vertical' : 'horizontal'}
			value={panelSize}
			min={range.min}
			max={range.max}
			// The primary pane is the panel before the handle, whose size the value gives.
			controls={handleIndex < panelConfigs.length ? panelId(handleIndex) : undefined}
			// The group finds its handles by this anchor, so a consumer cannot replace it.
			data-slot="resizable-handle"
			data-dragging={dataAttr(isDragging)}
			// The drag is the activation of the handle, and its moves and its end keep its
			// state true, so a consumer cannot cancel them.
			onPointerDown={composeEventHandlers(onPointerDown, press.onPointerDown, alwaysPress)}
			onPointerMove={composeEventHandlers(onPointerMove, press.onPointerMove, alwaysPress)}
			onPointerUp={composeEventHandlers(onPointerUp, press.onPointerUp, alwaysPress)}
			onPointerCancel={composeEventHandlers(onPointerCancel, press.onPointerCancel, alwaysPress)}
			onLostPointerCapture={composeEventHandlers(
				onLostPointerCapture,
				press.onLostPointerCapture,
				alwaysPress,
			)}
			step={STEP}
			pageStep={PAGE_STEP}
			onValueChange={(next) => resize(handleIndex, next - panelSize)}
			onKeyDown={onKeyDown}
			// A double-click resets the pair. A consumer can cancel it with `preventDefault`.
			onDoubleClick={composeEventHandlers(onDoubleClick, () => reset(handleIndex))}
			className={cn(k({ orientation }).handle, className)}
		/>
	)
}
