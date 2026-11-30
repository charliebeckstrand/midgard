'use client'

import type {
	OptionDescriptionProps,
	OptionLabelProps,
	OptionTextProps,
	SelectOptionProps,
} from '../../primitives/option/option'
import { createSelectOption } from '../../primitives/option/option'
import { useComboboxContext } from './context'

/** Props for {@link ComboboxOption}; `value` is matched against the combobox selection. The row `<div>` takes the rest. */
export type ComboboxOptionProps = SelectOptionProps

/** Props for {@link ComboboxLabel}; extends native `<span>` attributes. */
export type ComboboxLabelProps = OptionLabelProps

/** Props for {@link ComboboxText}; extends native `<span>` attributes. */
export type ComboboxTextProps = OptionTextProps

/** Props for {@link ComboboxDescription}; extends native `<span>` attributes. */
export type ComboboxDescriptionProps = OptionDescriptionProps

const { Option, Label, Text, Description } = createSelectOption({
	slotPrefix: 'combobox',
	activeDescendant: true,
	useSelection: useComboboxContext,
})

/** Supporting secondary text for a {@link ComboboxOption}. */
export const ComboboxDescription = Description

/** Primary text label for a {@link ComboboxOption}. */
export const ComboboxLabel = Label

/**
 * A selectable option (`role="option"`) in the panel of a {@link Combobox}. It
 * is the active-descendant variant: each option mints a stable `id` that the
 * input references, and DOM focus stays on the input. It reads the selection
 * state and the `onSelect` callback from the combobox context.
 */
export const ComboboxOption = Option

/** Stacks a {@link ComboboxLabel} over a {@link ComboboxDescription}. Without it, the description sits beside the label. */
export const ComboboxText = Text
