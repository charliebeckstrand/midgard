import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/option'

/** The slots of an option row. */
const slots = k()

/** Props for {@link OptionLabel}. @internal */
export type OptionLabelProps = ComponentProps<'span'>

/** Primary label for a select-like option. @internal */
export function OptionLabel({ className, ...props }: OptionLabelProps) {
	return <span {...props} className={cn(slots.label, className)} />
}

/** Props for {@link OptionDescription}. @internal */
export type OptionDescriptionProps = ComponentProps<'span'>

/** Secondary description for a select-like option. @internal */
export function OptionDescription({ className, children, ...props }: OptionDescriptionProps) {
	return (
		<span {...props} className={cn(slots.description, className)}>
			<span className="flex-1 truncate">{children}</span>
		</span>
	)
}

/** Props for {@link OptionText}. @internal */
export type OptionTextProps = ComponentProps<'span'>

/**
 * Stacks an {@link OptionLabel} over an {@link OptionDescription}. Without it,
 * the description sits beside the label. It takes the free width of the row.
 *
 * @internal
 */
export function OptionText({ className, ...props }: OptionTextProps) {
	return <span {...props} className={cn(slots.text, className)} />
}
