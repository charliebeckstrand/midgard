import type { OptionDescriptionProps, OptionTextProps } from '../../primitives/option/option-text'
import { OptionDescription, OptionText } from '../../primitives/option/option-text'

/** Props for {@link ListboxText}: the attributes of the slot that stacks the label over the description. */
export type ListboxTextProps = OptionTextProps

/** Props for {@link ListboxDescription}: the option's supporting-text slot attributes. */
export type ListboxDescriptionProps = OptionDescriptionProps

/**
 * Stacks a {@link ListboxLabel} over a {@link ListboxDescription}. Without it, the description sits beside the label.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function ListboxText(props: ListboxTextProps) {
	return <OptionText data-slot="listbox-text" {...props} />
}

/**
 * Supporting secondary text for a {@link ListboxOption}.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function ListboxDescription(props: ListboxDescriptionProps) {
	return <OptionDescription data-slot="listbox-description" {...props} />
}
