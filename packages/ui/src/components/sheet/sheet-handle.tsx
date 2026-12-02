'use client'

import { cn } from '../../core/cn'
import type { PanelAxis, PanelResize } from '../../hooks/use-panel-resize'
import { PanelHandle } from '../../primitives/panel/panel-handle'
import type { SheetPanelVariants } from '../../recipes/kata/sheet'
import { k } from '../../recipes/kata/sheet'

/** Props for {@link SheetHandle}. @internal */
export type SheetHandleProps = {
	/** The gesture bindings, from {@link usePanelResize} on the panel's owner. */
	handleProps: PanelResize['handleProps']
	/** The value and the keys, from {@link usePanelResize} on the panel's owner. */
	splitterProps: PanelResize['splitterProps']
	/** The id of the sheet panel, which the separator names in `aria-controls`. */
	controls: string
	/** Which edge the panel is docked to, which decides the edge the grip rides. */
	side: NonNullable<SheetPanelVariants['side']>
	/** The dimension that the drag resizes, which decides the line of the separator. */
	axis: PanelAxis
	className?: string
}

/**
 * The grab bar on the inner edge of a resizable sheet: a {@link PanelHandle}
 * standing on the edge that faces the screen.
 *
 * A sheet docked to a side is grabbed by a separator standing the other way
 * from the drawer's, so the grip stands with it. See the grip of the panel group for
 * why the orientation is the separator's line and not the axis it moves.
 *
 * @internal
 */
export function SheetHandle({
	handleProps,
	splitterProps,
	controls,
	side,
	axis,
	className,
}: SheetHandleProps) {
	// A panel resized across its width is grabbed by a separator standing upright.
	const orientation = axis === 'width' ? 'vertical' : 'horizontal'

	return (
		<PanelHandle
			slot="sheet-handle"
			orientation={orientation}
			handleProps={handleProps}
			splitterProps={splitterProps}
			controls={controls}
			className={cn(k.handle.base, k.handle.side[side], k.handle.bar[orientation], className)}
		/>
	)
}
