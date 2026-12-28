'use client'

import { memo } from 'react'
import { TableCell, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/grid'
import { useGridPhone } from './context'
import type { GridWindowRowProps } from './engine/grid-row/shell'

/** Props for {@link GridSectionRow}. @internal */
type GridSectionRowProps = {
	/** The text of the subtitle. */
	label: string
	/** The columns that the subtitle spans: the full visible column count. */
	colSpan: number
} & GridWindowRowProps

/**
 * The subtitle above the rows of one section (see `GridDataProps.rowSection`).
 * It has no control, and it is not a stop of the cursor. It is a row to assistive
 * tech, so it takes an `aria-rowindex`, as a group header does.
 *
 * @internal
 */
export const GridSectionRow = memo(function GridSectionRow({
	label,
	colSpan,
	...windowRow
}: GridSectionRowProps) {
	const phone = useGridPhone()

	return (
		<TableRow {...windowRow} data-grid-section="" role={phone ? 'row' : undefined}>
			<TableCell
				role={phone ? 'cell' : undefined}
				colSpan={colSpan}
				className={cn(
					k.row.section.cell,
					phone && k.phone.section,
					phone?.lead && k.phone.lead.section,
				)}
			>
				{label}
			</TableCell>
		</TableRow>
	)
})
