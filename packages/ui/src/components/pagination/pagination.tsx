'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { useIntl } from '../../primitives/intl/context'
import { PolymorphicStatic } from '../../primitives/polymorphic'
import type { scale } from '../../recipes/kata/pagination'
import { k } from '../../recipes/kata/pagination'
import { paginationMessages } from './pagination-messages'

/** Props for {@link Pagination}: the density `size` step atop native `<nav>` attributes. */
export type PaginationProps = {
	/**
	 * The density step of the page buttons, the gaps, and Previous and Next.
	 * Omit it to take the step of the nearest density scope. A step makes the
	 * pagination a density scope. A part with a `size` of its own keeps that
	 * step.
	 */
	size?: ScaleStep<typeof scale>
} & ComponentProps<'nav'>

/**
 * A row of links to the pages of a set of content. It is a navigation landmark,
 * named "Pagination" in the language of the reader. Pass `aria-label` to give
 * it another name. Page controls are ordinary, individually Tab-focusable
 * links/buttons; no roving keyboard model (matching `Nav`).
 *
 * The page buttons, the gaps, and Previous and Next take the step of the
 * nearest density scope. An explicit `size` makes the pagination that scope.
 *
 * @remarks
 * The root fills the inline axis and is a size container.
 * {@link PaginationPages} shows seven slots of pages at the `sm` container width
 * (24rem) and above, and five slots below it. Below the `2xs` width (18rem),
 * {@link PaginationList} keeps only the current page.
 * Previous and Next stay in view at each width. In a flex row, give the root a
 * width (for example `flex-1`), because a size container takes no width from
 * its content.
 */
export function Pagination({ size, className, children, ...props }: PaginationProps) {
	const intl = useIntl()

	return (
		<PolymorphicStatic
			as="nav"
			data-slot="pagination"
			// Previous and Next move the mark of the current page from outside the list.
			data-mark-group=""
			density={size}
			aria-label={intl.formatMessage(paginationMessages.label)}
			className={cn(k().base, className)}
			{...props}
		>
			{children}
		</PolymorphicStatic>
	)
}
