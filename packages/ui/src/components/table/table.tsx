import type { ComponentProps, ReactNode } from 'react'
import { Children } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/table'
import { k } from '../../recipes/kata/table'
import type { BoxOutline } from '../../structure/box/variants'
import { isElementOfType } from '../../utilities/children'
import type { TableCaptionProps } from './table-caption'
import { TableCaption } from './table-caption'
import { TableScroll } from './table-scroll'

/** Visual modifiers for {@link Table}: the `size` step, full-`bleed`, `outline` borders, zebra `striped` rows, and a `hover` row wash. */
export type TableVariants = {
	/**
	 * The density step of the cell padding. Omit it to take the step of the
	 * nearest density scope. A step makes the table a density scope, and the
	 * cells take it.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * Runs the table from edge to edge and removes the outer gutter.
	 * @defaultValue false
	 */
	bleed?: boolean
	/**
	 * Draws hairline borders around every cell. `true` uses the default weight.
	 * Pass `'subtle'` or `'strong'` to pick a different weight. The weights are
	 * those of the Card outline.
	 * @defaultValue false
	 */
	outline?: BoxOutline
	/**
	 * Zebra-stripes the body rows. `true` shades even rows (equivalent to
	 * `'even'`); pass `'odd'` to shade odd rows instead.
	 * @defaultValue false
	 */
	striped?: boolean | 'odd' | 'even'
	/**
	 * Washes the body row under the pointer with the standard hover tint,
	 * projected from the `<table>` onto its `tbody` rows. On a row that
	 * {@link TableVariants.striped} shades, the hover adds to the shade, so the
	 * row shows a stronger wash than either. Header rows are untouched.
	 * @defaultValue false
	 * @media hover
	 */
	hover?: boolean
}

/** Attributes spread onto the underlying `<table>` element, including a `ref` and arbitrary `data-*` keys. */
export type TableElementProps = ComponentProps<'table'> & {
	[key: `data-${string}`]: string | number | boolean | undefined
}

/**
 * Props for {@link Table}: the {@link TableVariants} modifiers plus a `tableProps` escape hatch onto the `<table>` element.
 * The root `<div>`, which is the scroll container, takes the rest. The name of
 * the table goes in `tableProps`, so the root takes no `aria-label` or
 * `aria-labelledby`.
 */
export type TableProps = TableVariants &
	Omit<ComponentProps<'div'>, 'aria-label' | 'aria-labelledby'> & {
		/** The class of the `<table>` element, not of the root. */
		className?: string
		/**
		 * Props spread onto the underlying `<table>` element. Use to attach a ref,
		 * keyboard handlers, or ARIA attributes (e.g. `role="grid"` for composite
		 * widgets) directly to the semantic element.
		 */
		tableProps?: TableElementProps
	}

/**
 * A styled `<table>`. Static leaf: renders in React Server Components. The
 * table owns `outline`, `striped`, and `hover` and projects them onto
 * descendant rows and cells. A `size` makes the scroll container a density
 * scope (Box `density`), so the cells and size-aware client children take its
 * step. Without a `size`, the cells follow the nearest scope around the table.
 * TableBody, TableCell, and TableHeader read no context.
 *
 * While the table is wider than its container, the scroll container is a tab
 * stop, so a keyboard user can scroll it with the arrow keys. It then also
 * takes `role="region"` and the name of the table, from `aria-label` or
 * `aria-labelledby` in `tableProps`, else from a {@link TableCaption} child. A
 * table that fits adds no tab stop.
 *
 * @remarks
 * Projection reaches descendant cells through DOM selectors, not React
 * context, so the native table semantics (`<thead>`/`<tbody>`/`<th scope>`)
 * stay intact for assistive tech. Pass `role="grid"` via `tableProps` only
 * for composite-widget tables that add a roving keyboard model.
 * @see {@link TableVariants} for the modifier axes.
 * @see {@link TableLoading} and {@link TableEmpty} for the loading and empty bodies.
 */
export function Table({
	bleed,
	outline,
	striped,
	hover,
	size,
	className,
	children,
	tableProps,
	...props
}: TableProps) {
	// `true` keeps the historical default of shading even rows.
	const stripe = striped === true ? 'even' : striped

	// A caption names the scroll region too, through its id or its plain text.
	const caption = captionProps(children)

	const captionText = typeof caption?.children === 'string' ? caption.children : undefined

	const ownLabel = tableProps?.['aria-label']

	const ownLabelledBy = tableProps?.['aria-labelledby']

	// A name in `tableProps` wins over the caption. Use the caption only when `tableProps` has no name.
	const ownName = ownLabel !== undefined || ownLabelledBy !== undefined

	// A caption with an id names the table through `labelledBy`, so it gives no label.
	const captionLabel = caption?.id ? undefined : captionText

	return (
		<TableScroll
			{...props}
			density={size}
			label={ownName ? ownLabel : captionLabel}
			labelledBy={ownName ? ownLabelledBy : caption?.id}
			className={k({ bleed }).scroll}
		>
			<table
				{...tableProps}
				className={cn(
					k({ outline, stripe: stripe || undefined, hover }).base,
					className,
					tableProps?.className,
				)}
			>
				{children}
			</table>
		</TableScroll>
	)
}

/** Finds the props of a {@link TableCaption} child, which the scroll region takes its name from. */
function captionProps(children: ReactNode): TableCaptionProps | undefined {
	for (const child of Children.toArray(children)) {
		if (isElementOfType(child, TableCaption)) return child.props
	}

	return undefined
}
