import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/stepper'

const { separator } = k()

/** Props for {@link StepperSeparator}: `className` plus `<li>` attributes, `ref` included. */
export type StepperSeparatorProps = ComponentProps<'li'>

/**
 * Decorative connector rule drawn between adjacent {@link StepperStep}s of a
 * horizontal row. The row of the stepper projects its axis onto it, and a
 * vertical row hides it. It is `aria-hidden`, so it carries no semantics for
 * assistive tech.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * It is an `<li>`, because the steps are in an `<ol>` in an interactive and in
 * a display-only stepper. The `aria-hidden` keeps it out of the step count.
 * The `ref` gets the `<li>` as an `HTMLLIElement`.
 */
export function StepperSeparator({ className, ...props }: StepperSeparatorProps) {
	const classes = cn(separator, className)

	// The row is an <ol>, which holds only <li> children.
	return <li data-slot="stepper-separator" aria-hidden="true" className={classes} {...props} />
}
