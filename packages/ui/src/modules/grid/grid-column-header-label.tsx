'use client'

import { ArrowDown, ArrowUp, Pin } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { useRef } from 'react'
import { Button } from '../../components/button'
import { Icon } from '../../components/icon'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { TouchTarget } from '../../primitives/touch'
import { HeadlessProvider } from '../../providers/headless'
import { k } from '../../recipes/kata/grid'
import { hasContent } from '../../utilities/children'
import { useGridResizing } from './context'
import { columnLabel } from './engine/grid-column/label'
import { gridMessages } from './engine/grid-messages'
import type { GridSortState } from './engine/grid-sort/state'
import type { PinColumn } from './grid-context-menu-utilities'
import type { GridColumn } from './types'
import { useGridTruncation } from './use-grid-truncation'

/**
 * The sort arrow of a sortable column: up or down on a sorted column. An
 * unsorted column holds a hidden arrow (`k.sort.icon.idle`), so the header
 * floor that the autosizer reads includes the arrow before the column sorts.
 *
 * @internal
 */
function sortDirectionIcon(direction: GridSortState['direction'] | undefined): ReactElement {
	if (direction === 'desc') return <Icon icon={ArrowDown} className={cn(k.sort.icon.base)} />

	return (
		<Icon
			icon={ArrowUp}
			className={cn(k.sort.icon.base, direction === undefined && k.sort.icon.idle)}
		/>
	)
}

/**
 * A column's title on a single line, truncated to an ellipsis when it overflows
 * the header. A truncated title gains a hover/focus {@link Tooltip} revealing the
 * full text. It shares the data cell's sub-pixel overflow detection, so the
 * header and its column clip in step. An untruncated title renders just the span;
 * the closed tooltip adds no surface.
 *
 * `control` wraps the title in the focusable control of a sortable header. That
 * control is then the tooltip trigger, so a keyboard focus opens the tooltip. A
 * title with no `control` is not focusable, and its tooltip opens on a pointer
 * hover only.
 *
 * @remarks Unlike {@link GridCellContent}, the header always mounts the tooltip
 * and gates it through `disabled`. The overflow `ResizeObserver` therefore never
 * detaches, and a widened column re-measures and closes the tooltip.
 * @internal
 */
function GridHeaderTitle({
	id,
	title,
	fallback,
	control,
}: {
	/** The id of the title span. The header cell takes its name from it. */
	id: string
	title: ReactNode
	/**
	 * The hidden text of a column with no title, from `columnLabel`. The header
	 * cell takes its name from the title span, so an empty span gives the
	 * header an empty name.
	 */
	fallback: string
	control?: (title: ReactElement) => ReactElement
}): ReactElement {
	// No settle key: the header cell re-renders on its own sized `width` prop
	// (drag and nudge alike), so the commit measure already re-runs at settle
	// (unlike the memoized body cells, which take the snapshot from the grid).
	const resizing = useGridResizing()

	const controlRef = useRef<HTMLElement>(null)

	// A drag renders the header on each frame. The body cells stand their
	// measure down through the drag, and so does the title; the render at the
	// settle measures it again. The control takes the focus, so its contact
	// arms the measure.
	const [ref, truncated] = useGridTruncation<HTMLSpanElement>(
		undefined,
		resizing,
		control && controlRef,
	)

	// `data-grid-content` marks the title leaf so the autosizer reads its
	// intrinsic width and decides the column's header-driven minimum. The header
	// cell refers to its `id` for its name.
	const span = (
		<span ref={ref} id={id} data-grid-content className={cn(k.head.title)}>
			{hasContent(title) ? title : <span className="sr-only">{fallback}</span>}
		</span>
	)

	return (
		// `!resizing` holds the tooltip closed through a column drag-resize: the
		// drag reflows the header, and the overflow tooltip would otherwise flash
		// open over the content the resize is reshaping. A string title is in the name of the control, and the tooltip echoes it,
		// so its description would repeat the name. Any other title leaves the
		// column id in the name, and the description gives the visible title.
		<Tooltip disabled={!truncated || resizing} echo={!!control && typeof title === 'string'}>
			{/* The trigger joins `controlRef` to the ref of the control it clones. */}
			<TooltipTrigger ref={control && controlRef}>{control ? control(span) : span}</TooltipTrigger>

			<TooltipContent className={cn(k.cell.tooltip)}>{title}</TooltipContent>
		</Tooltip>
	)
}

/** Props for {@link GridColumnHeaderLabel}. @internal */
type GridColumnHeaderLabelProps = {
	titleId: string
	column: Pick<GridColumn<unknown>, 'id' | 'title' | 'prefix' | 'suffix' | 'sortable'>
	direction: GridSortState['direction'] | undefined
	sortPriority: number | undefined
	toggleSort: (column: string | number, additive: boolean) => void
	interactive: boolean
}

/**
 * Title text, wrapped in a sort-toggle button when the column is sortable and
 * interactive. The title span takes `titleId`, so that the header cell can take
 * its name from the title alone (see `aria-labelledby` on the header). The
 * `prefix` and the `suffix` of the column go before and after the title,
 * outside the sort button.
 *
 * @internal
 */
export function GridColumnHeaderLabel(props: GridColumnHeaderLabelProps): ReactNode {
	const { prefix, suffix } = props.column

	const title = <GridColumnHeaderTitle {...props} />

	if (!hasContent(prefix) && !hasContent(suffix)) return title

	return (
		<span className={cn(k.head.titleGroup)}>
			{prefix}
			{title}
			{suffix}
		</span>
	)
}

/**
 * The title of {@link GridColumnHeaderLabel}, in the sort button of a sortable
 * column. The button is headless, and a headless `Button` has no hit area. So
 * the button holds its own `TouchTarget`.
 *
 * @internal
 */
function GridColumnHeaderTitle({
	titleId,
	column,
	direction,
	sortPriority,
	toggleSort,
	interactive,
}: GridColumnHeaderLabelProps): ReactNode {
	const intl = useIntl()

	if (!column.sortable || !interactive)
		return <GridHeaderTitle id={titleId} title={column.title} fallback={columnLabel(column)} />

	return (
		<HeadlessProvider>
			<GridHeaderTitle
				id={titleId}
				title={column.title}
				fallback={columnLabel(column)}
				control={(title) => (
					<Button
						type="button"
						// Enter on the header cell presses it (see `SORT_CONTROL`).
						data-grid-sort=""
						className={cn(k.sort.button)}
						// A Shift-click folds this column into the existing sort (multi-column);
						// a plain click collapses the sort to just this column.
						onClick={(event) => toggleSort(column.id, event.shiftKey)}
						// The explicit name overrides the inner badge, so fold the multi-column
						// sort priority into it; otherwise the digit is never announced (WCAG 1.3.1).
						aria-label={
							sortPriority != null
								? intl.formatMessage(gridMessages.sortByPriority, {
										column: columnLabel(column),
										priority: sortPriority,
									})
								: intl.formatMessage(gridMessages.sortBy, { column: columnLabel(column) })
						}
					>
						<TouchTarget>
							{title}
							{sortDirectionIcon(direction)}
							{sortPriority != null && (
								<span
									aria-hidden
									data-priority={intl.formatNumber(sortPriority)}
									className={cn(k.sort.badge)}
								/>
							)}
						</TouchTarget>
					</Button>
				)}
			/>
		</HeadlessProvider>
	)
}

/**
 * Pinned column header: its title, then an unpin button. The button is a host
 * with a `TouchTarget`, so it takes the hit area floor. A locked column shows
 * no indicator here, because its frozen edge is marked by the boundary border. A
 * scrolling column renders its title alone. Both bypass this.
 *
 * @internal
 */
export function GridPinnedHeaderLabel({
	column,
	pinColumn,
	label,
}: {
	column: Pick<GridColumn<unknown>, 'id' | 'title'>
	pinColumn: PinColumn
	label: ReactNode
}) {
	const intl = useIntl()

	return (
		<span className={cn(k.head.pinned.label)}>
			{label}
			<button
				type="button"
				className={cn(k.head.pinned.button)}
				aria-label={intl.formatMessage(gridMessages.unpinColumn, { column: columnLabel(column) })}
				onClick={() => pinColumn(column.id, false)}
			>
				<TouchTarget>
					<Icon icon={Pin} />
				</TouchTarget>
			</button>
		</span>
	)
}
