'use client'

import { memo, type ReactNode } from 'react'
import { Card } from '../../components/card'
import { dataAttr } from '../../core/data-attr'
import type { ContentHeightHost } from '../../primitives/content/context'
import { HeaderActions, HeaderActionsSlot } from '../../primitives/header'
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
import { DashboardTileControls, type DashboardTileControlsProps } from './dashboard-tile-controls'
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
	/** What the slot of the widget shows until the widget puts its controls in it. */
	headerActionsFallback?: ReactNode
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
	headerActionsFallback,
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

	// Edit mode swaps the menu and the edit controls in for the expand control.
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
				fallback={fallback}
				onError={onError}
				shape={shape}
			>
				{children}
			</DashboardTileExpand>
		)
	)

	// The header row holds a slot where the widget puts its own controls, such as
	// the touch menu button of a chart. Edit mode shows the edit controls there
	// instead, so the widget then has no slot. One value renders the slot and
	// tells the widget about it, so the two cannot disagree.
	const slotted = hasHeader && !editable

	// The fallback reads the scope of the tile, as the widget does, so it can draw
	// the controls from the same data. It is an app part in the chrome, so a throw
	// hides only the fallback.
	const fallbackActions = hasContent(headerActionsFallback) && (
		<DashboardTileContext value={id}>
			<DashboardTileGuard label={label} onError={onError}>
				{headerActionsFallback}
			</DashboardTileGuard>
		</DashboardTileContext>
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
						widget={slotted ? <HeaderActionsSlot>{fallbackActions}</HeaderActionsSlot> : null}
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
