'use client'

import { ChevronRight } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ReactNode } from 'react'
import { memo } from 'react'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import { TableScrollsContext } from '../../components/table/context'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useFocusPanelReturn } from '../../primitives/focus/use-focus-panel-return'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { MountHold } from '../../primitives/mount'
import { k } from '../../recipes/kata/grid'
import { GRID_ROLE, NO_PADDING } from './engine/grid-constants'
import { detailItemKey } from './engine/grid-items/items'
import { gridMessages } from './engine/grid-messages'
import { rowName } from './engine/grid-row/cell'
import type { GridWindowRowProps } from './engine/grid-row/shell'
import { GridNavCell } from './grid-nav-cell'
import { useGridNavStopProps } from './use-grid-nav-stop-props'
import { useGridRevealHold } from './use-grid-reveal-hold'

/** Props for {@link GridExpandToggle}. @internal */
type GridExpandToggleProps = {
	expanded: boolean
	/** Whether this row can expand; a non-expandable row renders no toggle. */
	expandable: boolean
	rowKey: string | number
	/** Human-readable row name for the toggle's label; falls back to the key. */
	rowLabel?: string
	toggle: (key: string | number) => void
	/**
	 * The id of the row's detail panel, or `undefined` while no panel is mounted
	 * (a windowed body mounts a panel only while it is open).
	 */
	panelId: string | undefined
}

/**
 * The disclosure chevron in an {@link GridColumn.expander} cell. It toggles the
 * row's detail panel, and carries `aria-expanded` and `aria-controls` naming the
 * panel, so assistive tech ties the two. It is the master-detail analog of the
 * group header's disclosure button. A row the binding marks non-expandable renders
 * nothing, so the column stays a quiet rail for it.
 *
 * @internal
 */
function GridExpandToggleImpl({
	expanded,
	expandable,
	rowKey,
	rowLabel,
	toggle,
	panelId,
}: GridExpandToggleProps) {
	const intl = useIntl()

	if (!expandable) return null

	const name = rowName(intl, rowLabel, rowKey)

	return (
		<Button
			type="button"
			variant="bare"
			onClick={() => toggle(rowKey)}
			data-grid-expander=""
			aria-expanded={expanded}
			aria-controls={panelId}
			// A stable name: `aria-expanded` gives the state, so a name with a verb
			// would say the state a second time.
			aria-label={intl.formatMessage(gridMessages.rowDetails, { row: name })}
		>
			{/* `data-open` rides the chevron element itself. An `Icon` clones it and
			    preserves props it doesn't set, and a lucide glyph forwards `data-*`
			    onto its `<svg>`. The rotate cue and the recipe's rotate class therefore
			    land on the same svg with no wrapper. The `Icon` also stamps
			    `data-slot="icon"`, so the Button reads the control as icon-only and
			    holds its square floor. */}
			<Icon
				icon={<Glyph icon={ChevronRight} data-open={dataAttr(expanded)} />}
				className={cn(k.detail.chevron)}
			/>
		</Button>
	)
}

/**
 * Memoized {@link GridExpandToggleImpl}. When a row re-renders, the toggle renders
 * again only when its own props change. @internal
 */
export const GridExpandToggle = memo(GridExpandToggleImpl)

/**
 * The element that takes the focus of a panel that closes: the expander of its
 * row, which is the row before the panel. In a grid with a cursor, it is the
 * table, because the table is the one tab stop there. @internal
 */
function returnTarget(panel: HTMLElement): HTMLElement | null {
	const table = panel.closest('table')

	if (table?.matches(GRID_ROLE)) return table

	return (
		panel.previousElementSibling?.querySelector<HTMLElement>(':scope > td [data-grid-expander]') ??
		null
	)
}

/** Props for {@link GridDetailRow}. @internal */
type GridDetailRowProps<T> = {
	rowKey: string | number
	/** The panel's DOM id, which the expander's `aria-controls` names. */
	panelId: string | undefined
	row: T
	/** Columns the panel spans: the full visible column count. */
	colSpan: number
	/** Whether the panel is open, driving its height reveal and AT visibility. */
	expanded: boolean
	/**
	 * Renders the detail content for the row. The panel calls it in its own
	 * render, so a memoized panel whose props hold skips the consumer's render.
	 */
	render: (row: T) => ReactNode
	/**
	 * Whether an open panel mounts at the closed track and then opens over the
	 * transition. A windowed body mounts a panel only when it opens, so it sets
	 * this for a panel that opens in view. A mounted panel ignores it.
	 * @defaultValue false
	 */
	enter?: boolean
} & GridWindowRowProps

/**
 * A master-detail panel row: a full-width `<tr>` whose single cell nests the
 * detail content. The nest is the same one-row CSS-grid reveal the group leaves
 * ride (`1fr` ↔ `0fr`). The panel therefore grows and shrinks to its content
 * height over a transition. That is reliable in a `<table>`, where a JS height
 * tween on a `<td>` is not. It stays mounted whatever the expansion; a closed panel is `inert` and
 * hidden from assistive tech, and its `id` ties back to the expander's
 * `aria-controls`. Once the reveal has shrunk it rests in
 * `<Activity mode="hidden">`, keeping its state but leaving the visible commit.
 * The track opens on the reveal's own flag rather than on `expanded`. That flag
 * carries a panel out of that rest over the transition, and not in a snap.
 *
 * A close with the focus in the panel gives the focus back (see
 * {@link returnTarget}). When a window removes this row in the commit of the
 * close, the focus keep of the grid gives it back (`useGridFocusKeep`). The table of the grid does not scroll itself when a
 * scroll region holds it, but a table in the panel does.
 *
 * @internal
 */
function GridDetailRowImpl<T>({
	rowKey,
	panelId,
	row,
	colSpan,
	expanded,
	render,
	enter = false,
	...windowRow
}: GridDetailRowProps<T>) {
	// A detail panel holds whatever the caller put in it (a nested grid, a chart),
	// so a closed one is the most expensive row the flat body keeps live.
	const {
		hold: revealHold,
		open: revealOpen,
		attachRow,
	} = useGridRevealHold(expanded, enter, windowRow.ref)

	const returnRef = useFocusPanelReturn(expanded, returnTarget)

	const rowRef = useComposedRefs<HTMLTableRowElement>(attachRow, returnRef)

	const navKey = detailItemKey(rowKey)

	const stopProps = useGridNavStopProps(navKey)

	return (
		<MountHold hold={revealHold} name="grid-detail-row">
			<tr
				{...windowRow}
				data-detail-row={String(rowKey)}
				aria-hidden={ariaAttr(!expanded)}
				inert={!expanded}
				ref={rowRef}
			>
				<td {...stopProps} colSpan={colSpan} style={NO_PADDING} className={cn(k.nav.cell)}>
					<div className={cn(k.detail.reveal.track)} data-open={dataAttr(revealOpen)}>
						<div className={cn(k.detail.reveal.clip)}>
							<section id={panelId} className={cn(k.detail.panel)}>
								<TableScrollsContext value={true}>{render(row)}</TableScrollsContext>
							</section>
						</div>
					</div>
					<GridNavCell stop={navKey} />
				</td>
			</tr>
		</MountHold>
	)
}

/**
 * Memoized {@link GridDetailRowImpl}. A window step, or a body render that
 * leaves the panel's props as they were, renders neither the panel nor the
 * consumer's detail content. @internal
 */
export const GridDetailRow = memo(GridDetailRowImpl) as typeof GridDetailRowImpl
