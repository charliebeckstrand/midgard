import type { OptionDescriptionProps, OptionTextProps } from '../../primitives/option/option-text'
import { OptionDescription, OptionText } from '../../primitives/option/option-text'

/** Props for {@link ComboboxText}; extends native `<span>` attributes. */
export type ComboboxTextProps = OptionTextProps

/** Props for {@link ComboboxDescription}; extends native `<span>` attributes. */
export type ComboboxDescriptionProps = OptionDescriptionProps

/**
 * Stacks a {@link ComboboxLabel} over a {@link ComboboxDescription}. Without it, the description sits beside the label.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function ComboboxText(props: ComboboxTextProps) {
	return <OptionText data-slot="combobox-text" {...props} />
}

/**
 * Supporting secondary text for a {@link ComboboxOption}.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function ComboboxDescription(props: ComboboxDescriptionProps) {
	return <OptionDescription data-slot="combobox-description" {...props} />
}
