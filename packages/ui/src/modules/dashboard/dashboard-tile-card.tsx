'use client'

import type { ReactNode } from 'react'
import { memo, useState } from 'react'
import { Card } from '../../components/card'
import { dataAttr } from '../../core/data-attr'
import type { ContentHeightHost } from '../../primitives/content/context'
import { HeaderActions } from '../../primitives/header'
import { useIntl } from '../../primitives/intl/context'
import type { Mount } from '../../primitives/mount'
import { SortableGrip } from '../../primitives/sortable/sortable-grip'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { k } from '../../recipes/kata/dashboard'
import { hasContent } from '../../utilities/children'
import { DashboardTileContext } from './context'
import { DashboardTileGuard } from './dashboard-tile-boundary'
import { DashboardTileClear } from './dashboard-tile-clear'
import { DashboardTileContent } from './dashboard-tile-content'
import type { DashboardTileControlsProps } from './dashboard-tile-controls'
import { DashboardTileControls } from './dashboard-tile-controls'
import { DashboardTileExpand } from './dashboard-tile-expand'
import { DashboardTileHeader } from './dashboard-tile-header'
import { DashboardTileMenu } from './dashboard-tile-menu'
import type { DashboardTileDrag } from './use-dashboard-tile-drag'

/** Props for {@link DashboardTileCard}. @internal */
export type DashboardTileCardProps = {
	/** The id of the tile. */
	id: string
	/** The name of the tile, for the grip, the controls, and the error text. */
	label: string
	/** The id of the title element, which names the tile. */
	titleId: string
	/** The heading of the tile. */
	title?: string
	/** The muted line under the title. */
	description?: ReactNode
	/** The text of the tooltip of the hint button after the title. */
	hint?: ReactNode
	/** The app controls in the header row, after the title. */
	actions?: ReactNode
	/** The controls of the widget that the header row draws, such as a `ChartHeaderActions`. */
	widgetActions?: ReactNode
	/** Whether the tile draws a header row. */
	hasHeader: boolean
	/** Whether the gestures of the board are live. */
	editable: boolean
	/** Whether this tile can move now, so the card shows its grip. */
	movable: boolean
	/** Whether this tile is the dragged tile. */
	dragging: boolean
	/** The props for the drag grip. */
	grip: DashboardTileDrag['grip']
	/** The mount policy of the content. */
	mount: Mount
	/** What the tile shows while its content suspends or is held back. */
	fallback: ReactNode
	/** Receives each error that a boundary of the tile catches. */
	onError: (error: unknown) => void
	/** Whether the expand control shows at rest. */
	expandable: boolean
	/** The `width / height` ratio of the tile on the board, which the expand dialog keeps. */
	shape: number
	/** The box that the widget can claim the height of its content from. */
	host: ContentHeightHost
	/** Clears a selection that the app holds and the tile shows. */
	onClear?: () => void
	/** The widget. */
	children?: ReactNode
} & Pick<DashboardTileControlsProps, 'onRemove' | 'onDuplicate' | 'shell'>

/**
 * The card of a tile: the grip, the header row, the menu in edit mode, and the
 * content box.
 *
 * The card takes the density step of the nearest density scope, so the title,
 * the pads, and the radius of each tile follow the density of the page.
 *
 * It renders again only when one of its props changes by identity. Each tile
 * reads the dnd-kit context, which changes when a drag lifts and when it drops.
 * A tile that is not dragged keeps its grip. Such a change therefore renders
 * only the thin shell of that tile.
 *
 * @internal
 */
export const DashboardTileCard = memo(function DashboardTileCard({
	id,
	label,
	titleId,
	title,
	description,
	hint,
	actions,
	widgetActions,
	hasHeader,
	editable,
	movable,
	dragging,
	grip,
	mount,
	fallback,
	onError,
	onRemove,
	onDuplicate,
	expandable,
	onClear,
	shape,
	shell,
	host,
	children,
}: DashboardTileCardProps) {
	const intl = useIntl()

	const slots = k({ editable: movable, dragging, floating: !hasHeader })

	// The grip is the only part of the tile that starts a drag, so the rest of
	// the card keeps touch scrolling. With the keyboard, Space lifts the tile,
	// each arrow key commits one step, and Space or Enter drops it. A tile with no header row
	// floats the grip on its corner.
	const handle = movable && (
		<SortableGrip
			data-slot="dashboard-handle"
			sortable={{ ...grip, dragging }}
			onKeyDown={grip.onKeyDown}
			onBlur={grip.onBlur}
			label={intl.formatMessage(sortableMessages.moveHandle, { item: label })}
			className={slots.handle}
		/>
	)

	// The menu is the path with no drag to each move and each resize of the tile.
	// A tile with no header row floats it on the end corner, across from the grip.
	const menu = movable && <DashboardTileMenu id={id} label={label} className={slots.menu} />

	// The controls of the widget are an app part in the chrome, so a throw hides
	// them. The quiet guard keeps them hidden for the mount, and so does this flag.
	const [widgetFailed, setWidgetFailed] = useState(false)

	const handleWidgetError = (error: unknown) => {
		setWidgetFailed(true)

		onError(error)
	}

	// The header row and the expand dialog draw the controls of the widget, such
	// as the View data button of a chart, when the app names them. One value
	// renders the controls and tells the widget about them, so the widget draws
	// no copy of its own and the two cannot disagree. A widget that the app names
	// no controls for keeps its own. When the controls fail, the widget draws its
	// own controls again.
	const named = hasHeader && !widgetFailed && hasContent(widgetActions)

	// In edit mode the content is inert, so no control of the widget can act. The
	// tile takes the controls of each widget and draws none. The header row shows
	// the edit controls instead.
	const slotted = editable || named

	// The controls read the scope of the tile, as the widget does, so they draw
	// from the same data.
	const widgetControls = named && !editable && (
		<span data-slot="dashboard-tile-widget-actions" className="contents">
			<DashboardTileContext value={id}>
				<DashboardTileGuard label={label} onError={handleWidgetError}>
					{widgetActions}
				</DashboardTileGuard>
			</DashboardTileContext>
		</span>
	)

	// Edit mode swaps the menu and the edit controls in for the expand control.
	// The expand dialog draws the controls of the widget in its title row, as
	// the header row of the tile does.
	const controls = editable ? (
		<>
			{menu}

			<DashboardTileControls
				label={label}
				onRemove={onRemove}
				onDuplicate={onDuplicate}
				shell={shell}
			/>
		</>
	) : (
		expandable && (
			<DashboardTileExpand
				id={id}
				label={label}
				title={title}
				description={description}
				hint={hint}
				widget={widgetControls}
				fallback={fallback}
				onError={onError}
				shape={shape}
			>
				{children}
			</DashboardTileExpand>
		)
	)

	return (
		<HeaderActions slotted={slotted}>
			<Card
				bg="surface"
				{...(title === undefined ? {} : { role: 'group', 'aria-labelledby': titleId })}
				data-dragging={dataAttr(dragging)}
				className={slots.card}
			>
				{!hasHeader && handle}

				{!hasHeader && menu}

				{hasHeader && (
					<DashboardTileHeader
						label={label}
						titleId={titleId}
						title={title}
						description={description}
						hint={hint}
						actions={actions}
						clear={<DashboardTileClear id={id} label={label} onClear={onClear} />}
						widget={widgetControls}
						handle={handle}
						shell={shell}
						editing={editable}
						onError={onError}
						controls={controls}
					/>
				)}

				<DashboardTileContent
					id={id}
					label={label}
					mount={mount}
					inert={editable}
					fallback={fallback}
					onError={onError}
					host={host}
				>
					{children}
				</DashboardTileContent>
			</Card>
		</HeaderActions>
	)
})
