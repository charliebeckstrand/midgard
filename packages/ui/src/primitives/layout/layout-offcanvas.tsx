'use client'

import type { ReactNode } from 'react'
import { useMemo, useRef } from 'react'
import { useOffcanvas } from '../../hooks/use-offcanvas'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import { OFFCANVAS_LAYOUT } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'
import { useFocusHide } from '../focus/use-focus-hide'
import { MountHold } from '../mount'
import { useMountHold } from '../mount/use-mount'
import { PanelRoot } from '../panel/panel-root'
import { LayoutOffcanvasContext, useLayoutOffcanvas } from './context'

/** Props for {@link LayoutOffcanvas}. @internal */
export type LayoutOffcanvasProps = {
	/**
	 * Where the panel is at each breakpoint: in a `drawer`, or `inline` in the
	 * layout. @defaultValue {@link OFFCANVAS_LAYOUT}
	 */
	layout?: Responsive<OffcanvasLayout>
	/** Fires when the drawer opens or closes, whatever drove it. */
	onOpenChange?: (open: boolean) => void
	/** The frame of the layout that holds the parts of the panel. */
	children: ReactNode
}

/**
 * The client root of the offcanvas panel of a static layout: a panel that
 * shows inline at a wide viewport and in a `Drawer` at a narrow one. It owns
 * the open state of the drawer, and closes the drawer when the viewport
 * reaches the inline layout. The layout renders the parts of the panel as its
 * children, so the frame stays static.
 *
 * @remarks A {@link LayoutOffcanvasDrawer} in it is the root of the drawer
 * parts. Each {@link LayoutOffcanvasHold} in it holds an inline copy of the
 * panel in a hidden `Activity` while the panel shows in the drawer.
 *
 * @internal
 */
export function LayoutOffcanvas({
	layout = OFFCANVAS_LAYOUT,
	onOpenChange,
	children,
}: LayoutOffcanvasProps) {
	const { open, setOpen, close, layout: filled, inline } = useOffcanvas({ layout, onOpenChange })

	const value = useMemo(
		() => ({ open, setOpen, close, inline, layout: filled }),
		[open, setOpen, close, inline, filled],
	)

	return <LayoutOffcanvasContext value={value}>{children}</LayoutOffcanvasContext>
}

/** Props for {@link LayoutOffcanvasDrawer}. @internal */
export type LayoutOffcanvasDrawerProps = {
	/** The drawer parts: the trigger and the panel of the drawer. */
	children: ReactNode
}

/**
 * The root of the drawer of the nearest {@link LayoutOffcanvas}
 * (`PanelRoot`, as `Drawer` is). It holds only the drawer parts, so a panel
 * part in the content of the layout does not find the drawer as its root.
 *
 * @internal
 */
export function LayoutOffcanvasDrawer({ children }: LayoutOffcanvasDrawerProps) {
	const { open, setOpen } = useLayoutOffcanvas()

	return (
		<PanelRoot open={open} onOpenChange={setOpen}>
			{children}
		</PanelRoot>
	)
}

/** Props for {@link LayoutOffcanvasHold}. @internal */
export type LayoutOffcanvasHoldProps = {
	/** The name of the `Activity` boundary, for the React tools. */
	name: string
	/** The inline copy of the panel. */
	children: ReactNode
}

/**
 * Holds the inline copy of an offcanvas panel. While the nearest
 * {@link LayoutOffcanvas} shows its panel in the drawer, the copy rests in a
 * hidden `Activity`: it keeps its DOM and its state, and its effects do not
 * run. Thus only the copy on screen runs effects. The server reads the layout
 * at the widest breakpoint, so the server markup holds the inline copy when
 * that layout is inline.
 *
 * @internal
 */
export function LayoutOffcanvasHold({ name, children }: LayoutOffcanvasHoldProps) {
	const hold = useMountHold(useLayoutOffcanvas().inline, 'always')

	return (
		<MountHold hold={hold} name={name}>
			{children}
		</MountHold>
	)
}

/** Props for {@link LayoutOffcanvasRegion}. @internal */
export type LayoutOffcanvasRegionProps = {
	/** The layout that shows the region. */
	layout: OffcanvasLayout
	/** The classes that show the region in that layout only. */
	className?: string
	/** Moves the focus when the region hides. The default is the one of {@link useFocusHide}. */
	moveFocus?: () => void
	/** The content of the region. */
	children: ReactNode
}

/**
 * A region that shows in one layout of the nearest {@link LayoutOffcanvas}, and
 * that the classes hide in the other. When the layout hides it with the focus
 * in it, the focus moves out of it ({@link useFocusHide}).
 *
 * @internal
 */
export function LayoutOffcanvasRegion({
	layout,
	className,
	moveFocus,
	children,
}: LayoutOffcanvasRegionProps) {
	const { inline } = useLayoutOffcanvas()

	const regionRef = useRef<HTMLDivElement>(null)

	useFocusHide(regionRef, inline === (layout === 'inline'), moveFocus)

	return (
		<div ref={regionRef} className={className}>
			{children}
		</div>
	)
}
