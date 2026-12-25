'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { cn } from '../../../core/cn'
import { useScrollRegion } from '../../../hooks/use-scroll-region'
import { useIntl } from '../../../primitives/intl/context'
import { intlMessages } from '../../../primitives/intl/intl-messages'
import { k } from '../../../recipes/kata/form-filters'
import { Flex } from '../../../structure/flex'
import { useFormFiltersRegions } from './context'

/**
 * Props for {@link FormFiltersRow}: the field row of the bar, and the `equal`
 * and scroll knobs that it owns. The `<div>` of the row takes the rest.
 *
 * @remarks
 * A `rail` row that overflows is a scroll region. The row then writes its own
 * `role`, `tabIndex`, and name, and removes them when the fields fit, so the
 * row takes none of these props. The name of the region comes from the bar.
 */
export type FormFiltersRowProps = Omit<
	ComponentProps<'div'>,
	'className' | 'role' | 'tabIndex' | 'aria-label' | 'aria-labelledby'
> & {
	/**
	 * Stretches each field to equal width.
	 * @defaultValue false
	 */
	equal?: boolean
	/**
	 * Classes for the row, in each layout.
	 *
	 * In a `rail`, the row is the scroll container, so the bar's padding belongs
	 * here rather than on the root's `className`. Set outside the scroll
	 * container, a padded band is dead to the wheel. The reader aims at the
	 * strip above or below the controls, most of the bar's own height, and
	 * nothing moves. Set here it scrolls with the fields.
	 */
	className?: string
}

/**
 * The field row of a {@link FormFilters} bar: the region that scrolls under a
 * `rail` layout, holding the fields.
 *
 * @remarks
 * The row sizes each `Field` in it. In a `stack`, a field fills the width that
 * the row has for it. In a `rail`, a field keeps its own width and does not
 * shrink. A class of the field wins over both. Put a control in a `Field` also
 * when it has no `Label`: some controls, such as a `Listbox`, render no box that
 * the row can size.
 *
 * A `rail`'s scroll rides the fields alone, so anything outside this row (a
 * {@link FormFiltersClear}, say) stays put while they travel under it. An action
 * that scrolls out of reach of what it acts on is one the reader has to go
 * looking for.
 *
 * The `min-w-0` is what lets the row overflow at all. A flex child sizes to its
 * content otherwise, and this one would push its siblings off the bar rather
 * than scroll.
 *
 * While a `rail` row overflows, the edge with more fields behind it fades
 * (`omote.rail`). The row is then also a tab stop and a region
 * ({@link useScrollRegion}), with the name of the bar, so a keyboard user can
 * scroll it. When the fields fit, the row carries none of these.
 */
export function FormFiltersRow({ equal, className, children, ref, ...props }: FormFiltersRowProps) {
	const { rail, direction, align, sizing, name } = useFormFiltersRegions()

	const intl = useIntl()

	// The name of a `rail` region when the bar has no name of its own.
	const scrollRegionRef = useScrollRegion(
		name.label || name.labelledBy ? name : { label: intl.formatMessage(intlMessages.filters) },
	)

	// Only a `rail` row is a scroll region. The consumer ref reaches the row in each layout.
	const setRowRef = useComposedRefs(rail ? scrollRegionRef : undefined, ref)

	return (
		<Flex
			{...props}
			ref={setRowRef}
			data-slot="form-filters-row"
			direction={direction}
			gap="sm"
			align={align}
			full
			flex="auto"
			className={cn(sizing, k({ equal, rail }).row, className)}
		>
			{children}
		</Flex>
	)
}
