'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import type { DensityStep } from '../../core/density/steps'
import type { ScrollRegionOptions } from '../../hooks/use-scroll-region'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { k } from '../../recipes/kata/table'
import { Box } from '../../structure/box'
import { TableScrollsContext, useTableScrolls } from './context'

/** Props for {@link TableScroll}. The `<div>` of the container takes the rest. @internal */
export type TableScrollProps = ScrollRegionOptions &
	ComponentProps<'div'> & {
		density?: DensityStep
	}

/**
 * The horizontal scroll container of a {@link Table}. It is the one client
 * part of the table, so the `Table` shell stays a static leaf. While the table
 * overflows, the edge with more columns behind it fades
 * (`omote.rail`), and the container is a tab stop and a named
 * region ({@link useScrollRegion}).
 *
 * A container that scrolls the table for it, such as a Grid with a sticky
 * header, turns all of this off ({@link TableScrollsContext}). It does so for
 * this table only: a table in a cell scrolls itself.
 *
 * @internal
 */
export function TableScroll({
	density,
	className,
	label,
	labelledBy,
	ref,
	children,
	...props
}: TableScrollProps) {
	const scrolls = useTableScrolls()

	const scrollRegionRef = useScrollRegion({ label, labelledBy })

	const composedRef = useComposedRefs(scrolls ? scrollRegionRef : undefined, ref)

	return (
		<Box
			data-slot="table"
			{...props}
			ref={composedRef}
			density={density}
			className={cn(k({ scrolls }).scroll, className)}
		>
			<TableScrollsContext value={true}>{children}</TableScrollsContext>
		</Box>
	)
}
