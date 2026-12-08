'use client'

import type { CSSProperties, PointerEventHandler, ReactNode } from 'react'
import { useEntryWindow } from '../../hooks/use-entry-window'
import { useHydrated } from '../../hooks/use-hydrated'

/** Props for {@link MapEntry}. @internal */
type MapEntryProps = {
	/** Whether the marks of the group enter: the `animate` of the plat. */
	animate: boolean
	/** The `data-slot` name of the group. */
	slot?: string | undefined
	/** The dim class of the mark. */
	className?: string | undefined
	onPointerLeave?: PointerEventHandler<SVGGElement> | undefined
	children: ReactNode
}

/**
 * The group of the drawn shapes of a mark, which holds their entry window
 * ({@link useEntryWindow}). Each shape takes its `k.entry` class, which acts
 * only in the window.
 *
 * A mark draws only after it registers with the plat, so the group mounts
 * after hydration, and the window opens on each animated map. The window
 * closes when the entry lands. A shape that mounts after that, such as a dot
 * that a zoom splits from a summary, shows at once. A legend toggle unmounts
 * the mark, so a mark that the toggle shows again enters again.
 *
 * @internal
 */
export function MapEntry({ animate, slot, className, onPointerLeave, children }: MapEntryProps) {
	const hydrated = useHydrated()

	const { props } = useEntryWindow(animate && hydrated)

	return (
		<g data-slot={slot} className={className} onPointerLeave={onPointerLeave} {...props}>
			{children}
		</g>
	)
}

/**
 * The style that gives the entry of a shape its delay (`--mark-delay`), so the
 * delay acts only in the entry window. `undefined` for a shape that does not
 * enter, or that does not wait.
 *
 * @param animate - Whether the shape enters.
 * @param delay - How long the entry waits, in seconds.
 * @internal
 */
export function entryDelay(animate: boolean, delay = 0): CSSProperties | undefined {
	return animate && delay > 0 ? ({ '--mark-delay': `${delay}s` } as CSSProperties) : undefined
}
