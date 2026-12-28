'use client'

import { useComposedRefs } from 'motion/react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { TableScrollsContext } from '../../components/table/context'
import { cn } from '../../core/cn'
import { createContext } from '../../core/create-context'
import type { DensityStep } from '../../core/density/steps'
import { useLazyModule } from '../../hooks/use-lazy-module'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { Density } from '../../primitives/density/context'
import { useDensityRoot } from '../../primitives/density/use-density-root'
import { k } from '../../recipes/kata/grid'
import { createLazyModule } from '../../utilities/lazy-module'
import type { GridContextMenuProps } from './grid-context-menu'
import { GridContextMenu } from './grid-context-menu'
import type { GridReorderRegionProps } from './grid-reorder-region'
import type { GridContextMenuOptions } from './types'
import { useGridClampAnchor } from './use-grid-clamp-anchor'

/**
 * The drag and drop module of the grid. It carries dnd-kit, so a grid that
 * takes no reorder does not load it.
 *
 * @internal
 */
const reorderKit = createLazyModule(() => import('./grid-reorder-region'))

/**
 * Loads the drag and drop module. Tests call it before a case that drags.
 * @internal
 */
export const loadGridReorderKit = reorderKit.load

/** Props for {@link GridRegion}. @internal */
type GridRegionProps<T> = {
	/**
	 * Whether the grid takes column or row reorder at all, from its props alone.
	 * The drag context mounts on this, so a change in the live gates below never
	 * remounts the table.
	 */
	reorderConfigured: boolean
	/** The right-click menu config, or `undefined` with no menu. */
	contextMenu: GridContextMenuOptions<T> | undefined
	/** Behavioral gate for the menus; the wrapper stays mounted either way (see GridContextMenu.enabled). */
	contextMenuEnabled: boolean
	children: ReactNode
} & Omit<GridReorderRegionProps<T>, 'children'> &
	Omit<GridContextMenuProps<T>, 'config' | 'enabled' | 'children'>

/**
 * Wraps the table region in its interaction layers: the reorder dnd context
 * (when the grid takes column or row reorder, see {@link GridReorderHost})
 * nested inside the right-click context menu (when configured). Split out of
 * {@link GridData} so its body stays within the cognitive-complexity budget.
 *
 * @internal
 */
export function GridRegion<T>({
	reorderConfigured,
	canReorder,
	columnSortable,
	rowReorderActive,
	rowSortable,
	contextMenu,
	contextMenuEnabled,
	children,
	...menu
}: GridRegionProps<T>) {
	const reordered = (
		<GridReorderHost
			configured={reorderConfigured}
			canReorder={canReorder}
			columnSortable={columnSortable}
			rowReorderActive={rowReorderActive}
			rowSortable={rowSortable}
		>
			{children}
		</GridReorderHost>
	)

	if (!contextMenu) return reordered

	// The menu moves of the columns stand down with the header drag that they
	// stand in for. The row moves are empty while the rows do not reorder.
	return (
		<GridContextMenu
			config={contextMenu}
			enabled={contextMenuEnabled}
			{...menu}
			columnMoves={canReorder ? menu.columnMoves : null}
		>
			{reordered}
		</GridContextMenu>
	)
}

/** Props for {@link GridReorderHost}. @internal */
type GridReorderHostProps<T> = Pick<
	GridRegionProps<T>,
	'canReorder' | 'columnSortable' | 'rowReorderActive' | 'rowSortable' | 'children'
> & {
	/** Whether the grid takes column or row reorder at all, from its props alone. */
	configured: boolean
}

/**
 * The reorder dnd context around the table region, or the region untouched
 * when the grid takes no reorder.
 *
 * @remarks A grid that takes a reorder loads the drag and drop module as it
 * mounts. Until the module is loaded, the region renders untouched, and the
 * headers and the rows render at rest, with the layout of their draggable
 * forms. The table then mounts again one time inside the dnd context of the
 * module, with the same layout. The module stays loaded for the page, so a grid
 * that mounts after the load gets the dnd context in its first render.
 *
 * @internal
 */
function GridReorderHost<T>({ configured, children, ...props }: GridReorderHostProps<T>) {
	const kit = useLazyModule(reorderKit, configured)

	if (!configured || !kit) return children

	return <kit.GridReorderRegion {...props}>{children}</kit.GridReorderRegion>
}

/**
 * The nearest density scope around the grid, read above the scope of its
 * table, or `null` when the root is the scope. An overlay that the grid spawns
 * renders at it, rather than at the tightened step of its cells. It holds the
 * scope, not the resolved step, so it comes from the markup and does not
 * change after hydration. The one reader is {@link GridOverlayDensity}.
 *
 * @internal
 */
const [GridOverlayDensityContext, useGridOverlayDensity] = createContext<DensityStep | null>(
	'GridOverlayDensity',
)

export { GridOverlayDensityContext }

/**
 * Restores the step around the grid inside an overlay whose trigger lives in
 * the table region, so a *dialog-sized* surface isn't sized like a *cell*.
 *
 * A portal is a DOM escape, not a React one. The surface stays a descendant of
 * the trigger, so it inherits the scope of the table unless something says otherwise.
 * Only the surface is wrapped, never the trigger: the trigger is header chrome
 * and belongs at the header's density.
 *
 * @internal
 */
export function GridOverlayDensity({ children }: { children: ReactNode }) {
	const scope = useGridOverlayDensity()

	const root = useDensityRoot()

	return <Density step={scope ?? root}>{children}</Density>
}

/**
 * The inline size of a {@link GridScrollRegion}: its `maxHeight` cap. A `fill`
 * region flexes into its parent's box, so it takes no inline size. @internal
 */
function capStyle(maxHeight: string | undefined): CSSProperties | undefined {
	if (!maxHeight || maxHeight === 'fill') return undefined

	return { maxHeight }
}

/** Props for {@link GridScrollRegion}. @internal */
type GridScrollRegionProps = {
	/** Whether the table needs the scroll wrapper (a sticky header or a `maxHeight`). */
	active: boolean
	scrollRef: RefObject<HTMLDivElement | null>
	maxHeight: string | undefined
	/** Whether the table holds a master-detail body. */
	expandable: boolean
	/** Whether the table holds a grouped body, under client or manual grouping, or a sectioned body. */
	grouped: boolean
	/** Whether the body is a window. A flat master-detail or grouped body clears the native scroll anchor after a clamp (see {@link useGridClampAnchor}). A windowed one turns the native scroll anchor off (see `k.sticky.wrapper.windowed`). */
	virtualized: boolean
	/** Whether a row of a flat window differed from the estimate, so the window measures each row and turns the native scroll anchor off. */
	mixed: boolean
	/**
	 * Whether the wrapper is a tab stop while it overflows ({@link useScrollRegion}).
	 * It is `true` when no keyboard cursor moves through the rows. Without it, a
	 * keyboard user has no other way to scroll to the
	 * rows below the first window (WCAG 2.1.1).
	 */
	keyboardScroll: boolean
	children: ReactNode
}

/**
 * The sticky/virtualized scroll container around the table, or the table
 * untouched when no scroll wrapper is needed. `maxHeight="fill"` sizes by
 * flexing into the parent's box (see `k.sticky.wrapper.fill`) rather than an
 * inline cap; any other value caps the wrapper directly. Split out of {@link GridData} so the
 * branching stays off its complexity budget.
 *
 * @internal
 */
export function GridScrollRegion({
	active,
	scrollRef,
	maxHeight,
	expandable,
	grouped,
	virtualized,
	mixed,
	keyboardScroll,
	children,
}: GridScrollRegionProps) {
	// A master-detail or grouped body anchors its rows with the native scroll
	// anchor, and with the start anchor of its window when it is a window.
	const itemBody = expandable || grouped

	useGridClampAnchor(scrollRef, active && itemBody && !virtualized)

	// The table inside has the name of the grid, so the wrapper takes no name of
	// its own. A screen reader reads the table when the wrapper has the focus.
	const scrollRegionRef = useScrollRegion()

	const composedRef = useComposedRefs<HTMLDivElement>(
		scrollRef,
		keyboardScroll ? scrollRegionRef : undefined,
	)

	if (!active) return children

	const fillHeight = maxHeight === 'fill'

	return (
		<div
			ref={composedRef}
			data-slot="grid-scroll"
			className={cn(
				k.sticky.wrapper.base,
				keyboardScroll && k.sticky.wrapper.focus,
				virtualized && (itemBody || mixed) && k.sticky.wrapper.windowed,
				fillHeight && k.sticky.wrapper.fill,
			)}
			style={capStyle(maxHeight)}
		>
			{/* The wrapper scrolls the table, so the table does not scroll itself. */}
			<TableScrollsContext value={false}>{children}</TableScrollsContext>
		</div>
	)
}
