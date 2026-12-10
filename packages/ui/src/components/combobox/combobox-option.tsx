'use client'

import type { ReactNode } from 'react'
import type { SelectOptionProps } from '../../primitives/option/option'
import { createSelectOption } from '../../primitives/option/option'
import type { OptionLabelProps } from '../../primitives/option/option-text'
import type { VirtualOptionsProps } from '../../primitives/virtual/virtual-options'
import { VirtualOptions } from '../../primitives/virtual/virtual-options'
import { useComboboxContext } from './context'

/** Props for {@link ComboboxOption}; `value` is matched against the combobox selection. The row `<div>` takes the rest. */
export type ComboboxOptionProps = SelectOptionProps

/**
 * Props for {@link ComboboxOptions}: the `items`, their `getKey`, an optional
 * `isDisabled`, and the render function of each item. The presentational
 * wrapper `<div>` takes the rest.
 *
 * @typeParam T - The item type.
 */
export type ComboboxOptionsProps<T> = Omit<VirtualOptionsProps<T>, 'getTextValue'>

/** Props for {@link ComboboxLabel}; extends native `<span>` attributes. */
export type ComboboxLabelProps = OptionLabelProps

const { Option, Label } = createSelectOption({
	slotPrefix: 'combobox',
	activeDescendant: true,
	useSelection: useComboboxContext,
})

/** Primary text label for a {@link ComboboxOption}. */
export const ComboboxLabel = Label

/**
 * A selectable option (`role="option"`) in the panel of a {@link Combobox}. It
 * is the active-descendant variant: each option mints a stable `id` that the
 * input references, and DOM focus stays on the input. It reads the selection
 * state and the `onSelect` callback from the combobox context.
 */
export const ComboboxOption = Option

/**
 * The options of a {@link Combobox} from a list of items, each drawn by the
 * `children` render function as a {@link ComboboxOption}. Past 100 items, it
 * renders only the options in view, and the arrow keys still reach each item.
 * Each option takes its id from `getKey`, and its true `aria-setsize` and
 * `aria-posinset`. Put a create row into the `items` too, after the matches:
 * past 100 items, the arrow keys move through the items alone.
 *
 * @typeParam T - The item type.
 */
export const ComboboxOptions: <T>(props: ComboboxOptionsProps<T>) => ReactNode = VirtualOptions
