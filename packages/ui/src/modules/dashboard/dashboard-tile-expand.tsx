'use client'

import { Maximize2 } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { useState } from 'react'
import { Button } from '../../components/button'
import {
	Dialog,
	DialogBody,
	DialogClose,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogTitle,
	DialogTrigger,
} from '../../components/dialog'
import { IconButton } from '../../components/icon-button'
import { HeaderActions } from '../../primitives/header'
import { IntlMessage } from '../../primitives/intl'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/dashboard'
import { hasContent } from '../../utilities/children'
import { gripOrBoard } from './dashboard-focus'
import { dashboardMessages } from './dashboard-messages'
import { DashboardTileGuard } from './dashboard-tile-boundary'
import { DashboardTileContent } from './dashboard-tile-content'
import { DashboardTileHint } from './dashboard-tile-hint'

/** Props for {@link DashboardTileExpand}. @internal */
export type DashboardTileExpandProps = {
	/** The id of the tile, which the scope hooks read in the dialog too. */
	id: string
	/** The name of the tile, for the accessible names. */
	label: string
	/** The heading of the tile. Without it, the dialog takes `label` as its accessible name. */
	title?: string
	/** The muted line under the title. */
	description?: ReactNode
	/** The text of the tooltip of the hint button after the title. */
	hint?: ReactNode
	/**
	 * The controls of the widget that the title row draws, as the header row of
	 * the tile draws them. The widget in the dialog then draws no copy of them.
	 */
	widget?: ReactNode
	/** What the dialog shows while the content suspends. */
	fallback: ReactNode
	/** Receives each error that a boundary in the dialog catches. */
	onError: (error: unknown) => void
	/**
	 * The `width / height` ratio of the cell of the tile on the board. The content
	 * box of the dialog takes it when the content box of the tile has no size.
	 */
	shape: number
	/** The widget. */
	children?: ReactNode
}

/** A tile shell. @internal */
const TILE_SELECTOR = '[data-slot="dashboard-tile"]'

/** The content box of a tile. @internal */
const CONTENT_SELECTOR = '[data-slot="dashboard-tile-content"]'

/**
 * The `returnFocusTo` of the dialog, and the ref of the expand control that
 * finds the tile. While the control is in the page, `current` gives no
 * element, and the focus goes back to the control. When the control unmounted
 * with the dialog, `current` gives the grip of the tile, else the board. The
 * focus therefore never falls to the page. The dialog reads it after the
 * commit that unmounts it (`useFocusReturn`). Edit mode unmounts the control
 * and mounts the grip in one commit, so the read finds the grip.
 */
function createReturnTarget() {
	let control: HTMLElement | null = null

	let tile: HTMLElement | null = null

	return {
		attach: (node: HTMLElement | null) => {
			if (!node) return

			control = node

			tile = node.closest<HTMLElement>(TILE_SELECTOR)
		},
		/**
		 * The `width / height` ratio of the content box of the tile, or `null` when
		 * the box has no size. The header row of the tile is fixed in px, so this
		 * box is wider than the cell, and more so on a narrow board.
		 */
		contentShape: () => {
			const box = tile?.querySelector<HTMLElement>(CONTENT_SELECTOR)

			if (!box || box.clientWidth <= 0 || box.clientHeight <= 0) return null

			return box.clientWidth / box.clientHeight
		},
		returnFocusTo: {
			get current() {
				if (control?.isConnected || !tile?.isConnected) return null

				return gripOrBoard([tile], tile)
			},
		} satisfies RefObject<HTMLElement | null>,
	}
}

/**
 * The expand control of a tile at rest, and the dialog that it opens. The dialog
 * renders the widget a second time, at a larger size, inside the scope of the
 * same tile. The widget therefore sees the same query in the dialog as on the
 * board, and a selection that it makes there records the same tile.
 *
 * Edit mode unmounts the control. When the dialog is open then, it closes, and
 * the focus goes to the grip of the tile. A tile with no grip, such as a static
 * tile, gives the focus to the board.
 *
 * @internal
 */
export function DashboardTileExpand({
	id,
	label,
	title,
	description,
	hint,
	widget,
	fallback,
	onError,
	shape,
	children,
}: DashboardTileExpandProps) {
	const intl = useIntl()

	const [open, setOpen] = useState(false)

	// The dialog mounts on the first open. Until then, a render of the tile runs none of its hooks.
	const [seen, setSeen] = useState(false)

	const [{ attach, returnFocusTo, contentShape }] = useState(createReturnTarget)

	// The shape of the content box of the tile when the dialog opens. A widget in
	// the dialog thus gets the shape that it had on the board: a chart that holds
	// its ratio fills the box, and gets no empty band under it.
	const [openShape, setOpenShape] = useState<number | null>(null)

	const handleOpenChange = (next: boolean) => {
		if (next) {
			setSeen(true)

			setOpenShape(contentShape())
		}

		setOpen(next)
	}

	const slots = k()

	// The title row shows only with something in it. A description alone then
	// gets no empty row above it.
	const titled = title !== undefined || hasContent(hint) || hasContent(widget)

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogTrigger>
				<IconButton
					ref={attach}
					data-slot="dashboard-tile-expand"
					aria-label={intl.formatMessage(dashboardMessages.expand, { label })}
					icon={Maximize2}
				/>
			</DialogTrigger>

			{seen && (
				<DialogPanel
					width="5xl"
					returnFocusTo={returnFocusTo}
					{...(title === undefined ? { 'aria-label': label } : {})}
					className={slots.expandedPanel}
				>
					{/* The dialog is a scope of its own, so the copy of the widget there does
					    not reach the header row of the tile behind the dialog. */}
					<HeaderActions slotted={hasContent(widget)}>
						{(titled || hasContent(description)) && (
							<DialogHeader>
								{/* The title row is the bar of the tile: the title and the hint
								    button, then the controls of the widget. */}
								{titled && (
									<div className={slots.expandedTitle}>
										<div className={slots.lead}>
											{title !== undefined && <DialogTitle>{title}</DialogTitle>}

											{hasContent(hint) && (
												<DashboardTileHint label={label} hint={hint} onError={onError} />
											)}
										</div>

										{widget}
									</div>
								)}

								{hasContent(description) && (
									// The guard holds the whole slot. A failed description then leaves no empty
									// element for the `aria-describedby` of the dialog.
									<DashboardTileGuard label={label} onError={onError}>
										<DialogDescription>{description}</DialogDescription>
									</DashboardTileGuard>
								)}
							</DialogHeader>
						)}

						<DialogBody>
							<div
								data-slot="dashboard-tile-expanded"
								style={{ aspectRatio: openShape ?? shape }}
								className={slots.expanded}
							>
								<DashboardTileContent
									id={id}
									label={label}
									mount="always"
									inert={false}
									fallback={fallback}
									onError={onError}
									// The dialog keeps the shape of the tile, so a widget there claims nothing.
									contentHeight={false}
								>
									{children}
								</DashboardTileContent>
							</div>
						</DialogBody>
					</HeaderActions>

					<DialogFooter>
						<DialogClose>
							<Button type="button">
								<IntlMessage message={intlMessages.close} />
							</Button>
						</DialogClose>
					</DialogFooter>
				</DialogPanel>
			)}
		</Dialog>
	)
}
