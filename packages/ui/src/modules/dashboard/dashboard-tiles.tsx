'use client'

import type { ReactNode } from 'react'
import { memo, useMemo } from 'react'
import { Text } from '../../components/text'
import { useIntl } from '../../primitives/intl/context'
import type { Mount } from '../../primitives/mount'
import { k } from '../../recipes/kata/dashboard'
import { DashboardTileRankContext, useDashboardTileRank, useDashboardWidgets } from './context'
import { dashboardMessages } from './dashboard-messages'
import type { DashboardTileProps } from './dashboard-tile'
import { DashboardTile } from './dashboard-tile'
import { sortByOrder } from './engine/dashboard-layout'
import type { DashboardSpecTile } from './engine/dashboard-spec'
import type { DashboardWidget, DashboardWidgetRegistry, DashboardWidgetRenderer } from './types'
import { useDashboardStore } from './use-dashboard-store'

/**
 * The line that a spec tile shows when no widget claims its kind. It names the
 * kind, because the name is the one fact that the user and the developer can
 * both act on.
 */
const statedFallback: DashboardWidgetRenderer = (tile) => (
	<DashboardTileMissing widget={tile.widget} />
)

// The line of the fallback, in the language of the reader.
function DashboardTileMissing({ widget }: { widget: string }) {
	const intl = useIntl()

	return (
		<div data-slot="dashboard-tile-missing" className={k().missing}>
			<Text tone="muted">{intl.formatMessage(dashboardMessages.missing, { widget })}</Text>
		</div>
	)
}

/**
 * The widget of the kind `name` in `widgets`, or `undefined` when no widget
 * claims it. It reads an own key only. A name from storage such as
 * "constructor" is then no widget, and not a member of the object prototype.
 *
 * @internal
 */
export function findWidget(
	widgets: DashboardWidgetRegistry['widgets'],
	name: string,
): DashboardWidget | undefined {
	return Object.hasOwn(widgets, name) ? widgets[name] : undefined
}

/**
 * The props of a `DashboardTile` that give its demands, which place it on the board.
 *
 * @internal
 */
export type DashboardTileDemandProps = Pick<
	DashboardTileProps,
	'ratio' | 'minWidth' | 'defaultSize' | 'minSize' | 'maxSize'
>

/**
 * The props of the `DashboardTile` of a spec tile that place it, from the widget
 * of its kind. The board reads them to place the tile on the server, and the
 * tile gives them to the store, so both read the same demands.
 *
 * @internal
 */
export function specTileDemands(
	tile: DashboardSpecTile,
	widget: DashboardWidget | undefined,
): DashboardTileDemandProps {
	return {
		ratio: widget?.ratio,
		// A tile with no widget shows a line of text. It demands no width, so a
		// narrow saved span never re-packs the board or stops edit mode.
		minWidth: widget === undefined ? 0 : widget.minWidth,
		defaultSize: tile.defaultSize ?? widget?.defaultSize,
		minSize: widget?.minSize,
		maxSize: widget?.maxSize,
	}
}

/** Props for {@link DashboardTiles}. */
export type DashboardTilesProps = {
	/**
	 * The spec tiles. Each `id` must be unique on the board. The board renders
	 * them by their place, and this order places a tile that has no entry yet.
	 */
	tiles: readonly DashboardSpecTile[]
	/**
	 * The controls in the header row of each tile after the title, for example a
	 * menu or a badge. Hoist it or wrap it in `useCallback`: a fresh function
	 * renders each spec tile again. To remove a tile, use `onRemove`, which moves
	 * the focus and announces the change.
	 *
	 * @remarks
	 * The callback runs inside the actions boundary of its tile. When it throws,
	 * the controls of that tile go away, and `onTileError` receives the error. A new
	 * spec tile or a new callback does not bring them back. A new mount of the tile does.
	 *
	 * When you set the callback, each tile draws a header row, also for a result of
	 * `undefined`. A tile with no title then shows its grip in that row.
	 */
	actions?: (tile: DashboardSpecTile) => ReactNode
	/**
	 * Fires when the user presses the remove control of a spec tile. When set, edit
	 * mode shows that control on each tile. Apply it with `removeSpecTile`. Hoist it
	 * or wrap it in `useCallback`.
	 */
	onRemove?: (tile: DashboardSpecTile) => void
	/**
	 * Fires when the user presses the duplicate control of a spec tile. When set,
	 * edit mode shows that control on each tile. Apply it with `duplicateSpecTile`.
	 * Hoist it or wrap it in `useCallback`.
	 */
	onDuplicate?: (tile: DashboardSpecTile) => void
	/**
	 * Shows an expand control on each tile at rest.
	 * @defaultValue false
	 */
	expandable?: boolean
}

/**
 * The spec tiles of a dashboard, each rendered as a `DashboardTile` through the
 * widget kinds of the nearest `DashboardWidgetProvider`. Place it inside a
 * `Dashboard`, beside any JSX tiles.
 *
 * The kind gives the tile its `ratio`, its `minWidth`, its `fitContent`, its
 * `defaultSize`, its `minSize` and `maxSize`, and its `widgetActions`. The spec
 * tile gives the title and the description, and its own `defaultSize` replaces
 * the one of the kind. The provider `mount`
 * applies to each tile. A kind that no widget claims keeps its tile, and the
 * content box states the gap.
 * That tile demands no width, so it never re-packs the board. While its content
 * is held back or suspends, a spec tile shows the default placeholder.
 *
 * The tiles render in reading order, by row and then by column, and not in the
 * order of `tiles`. In edit mode the markup holds still, and the new order takes
 * effect when edit mode ends.
 *
 * Each spec tile renders through a memoized component. A spec tile that keeps its
 * object, under a registry that keeps its widget, does not render again when the
 * app commits a new layout.
 *
 * The renderer of a kind runs inside the error boundary of its tile. A renderer
 * that throws, for example on saved `options` of an old shape, fails only its own
 * tile, and `onTileError` receives it. The `actions` callback runs inside the
 * boundary of the header controls, so a throw there hides only those controls.
 *
 * @example
 * ```tsx
 * const remove = useCallback((tile) => setSpec((spec) => removeSpecTile(spec, tile.id)), [])
 *
 * <Dashboard aria-label="Sales" layout={{ value: spec.layout, onValueChange: setLayout }}>
 *   <DashboardTiles tiles={spec.tiles} onRemove={remove} expandable />
 * </Dashboard>
 * ```
 */
export function DashboardTiles({
	tiles,
	actions,
	onRemove,
	onDuplicate,
	expandable,
}: DashboardTilesProps) {
	// DashboardTile defaults `mount` and `expandable`, so each passes through as given.
	const { widgets, fallback = statedFallback, mount } = useDashboardWidgets()

	// The slot and the group of this element. Each spec tile adds its index in `tiles`.
	const [slot, group] = useDashboardTileRank()

	const order = useDashboardStore((view) => view.order)

	// The markup follows the board, so the keyboard and assistive tech meet the
	// tiles as the eye reads them. A tile with no entry yet goes last, in spec order.
	const ordered = useMemo(
		() => sortByOrder([...tiles.entries()], order, ([, tile]) => tile.id),
		[tiles, order],
	)

	return (
		<>
			{ordered.map(([index, tile]) => (
				<DashboardSpecTileView
					key={tile.id}
					tile={tile}
					slot={slot}
					group={group}
					index={index}
					widget={findWidget(widgets, tile.widget)}
					fallback={fallback}
					mount={mount}
					actions={actions}
					onRemove={onRemove}
					onDuplicate={onDuplicate}
					expandable={expandable}
				/>
			))}
		</>
	)
}

/** Props for {@link DashboardSpecTileBody}. @internal */
type DashboardSpecTileBodyProps = {
	/** Draws the widget of the spec tile. */
	render: DashboardWidgetRenderer
	/** The spec tile. */
	tile: DashboardSpecTile
}

/**
 * The widget of one spec tile. The renderer runs here, inside the error boundary
 * and the Suspense boundary of its tile. A renderer that throws, for example on
 * saved `options` of an old shape, then fails only its own tile.
 *
 * @internal
 */
function DashboardSpecTileBody({ render, tile }: DashboardSpecTileBodyProps) {
	return render(tile)
}

/** Props for {@link DashboardSpecTileActions}. @internal */
type DashboardSpecTileActionsProps = {
	/** Draws the header controls of the spec tile. */
	actions: (tile: DashboardSpecTile) => ReactNode
	/** The spec tile. */
	tile: DashboardSpecTile
}

/**
 * The header controls of one spec tile, or the controls of its widget. The
 * callback runs here, inside the guard of its part in the header row. A
 * callback that throws then hides only that part of its tile.
 *
 * @internal
 */
function DashboardSpecTileActions({ actions, tile }: DashboardSpecTileActionsProps) {
	return actions(tile)
}

/** Props for {@link DashboardSpecTileView}. @internal */
type DashboardSpecTileViewProps = {
	/** The spec tile. */
	tile: DashboardSpecTile
	/**
	 * The slot of the `DashboardTiles` among the children of the board, or the slot
	 * of the component that renders it.
	 */
	slot: number
	/** The group of the `DashboardTiles` in its slot. */
	group: number
	/** The index of the spec tile in `tiles`. With `slot` and `group`, it gives the rank of the tile. */
	index: number
	/** The widget of its kind, or `undefined` when no widget claims it. */
	widget: DashboardWidget | undefined
	/** Draws a tile whose kind no widget claims. */
	fallback: DashboardWidgetRenderer
	/** The mount policy of the content. */
	mount?: Mount
	/** The header controls of the tile. */
	actions?: (tile: DashboardSpecTile) => ReactNode
	/** Fires when the user presses the remove control of the spec tile. */
	onRemove?: (tile: DashboardSpecTile) => void
	/** Fires when the user presses the duplicate control of the spec tile. */
	onDuplicate?: (tile: DashboardSpecTile) => void
	/** Shows an expand control on the tile at rest. */
	expandable?: boolean
}

/**
 * One spec tile as a `DashboardTile`. It renders again only when one of its
 * props changes by identity. It gives the tile its rank in the markup, so a tile
 * with no entry takes its row in markup order.
 *
 * @internal
 */
const DashboardSpecTileView = memo(function DashboardSpecTileView({
	tile,
	slot,
	group,
	index,
	widget,
	fallback,
	mount,
	actions,
	onRemove,
	onDuplicate,
	expandable,
}: DashboardSpecTileViewProps) {
	const render = widget?.render ?? fallback

	return (
		<DashboardTileRankContext value={{ rank: [slot, group, index], grouped: false }}>
			<DashboardTile
				id={tile.id}
				title={tile.title}
				description={tile.description}
				actions={actions && <DashboardSpecTileActions actions={actions} tile={tile} />}
				widgetActions={
					widget?.widgetActions && (
						<DashboardSpecTileActions actions={widget.widgetActions} tile={tile} />
					)
				}
				{...specTileDemands(tile, widget)}
				fitContent={widget?.fitContent}
				mount={mount}
				onRemove={onRemove && (() => onRemove(tile))}
				onDuplicate={onDuplicate && (() => onDuplicate(tile))}
				expandable={expandable}
			>
				<DashboardSpecTileBody render={render} tile={tile} />
			</DashboardTile>
		</DashboardTileRankContext>
	)
})
