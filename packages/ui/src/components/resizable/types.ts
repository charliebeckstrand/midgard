import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'

/**
 * Resolved size constraints for one panel, in percentages of the group, read
 * from {@link ResizablePanel} props.
 *
 * @internal
 */
export type PanelConfig = {
	/** The panel element's React key, as `Children.toArray` gives it. It names the panel in the set. */
	key: string
	defaultSize: number
	minSize: number
	maxSize: number
}

/** The steps of one handle drag, which its press calls. @internal */
export type ResizableDrag = {
	move: (point: AxisPoint) => void
	end: () => void
	/** Puts back the sizes of the start. */
	cancel: () => void
}
