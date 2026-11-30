'use client'

import type {
	OptionDescriptionProps,
	OptionLabelProps,
	OptionTextProps,
	SelectOptionProps,
} from '../../primitives/option/option'
import { createSelectOption } from '../../primitives/option/option'
import { useListboxContext } from './context'

/** Props for {@link ListboxOption}: a selectable `value` plus the shared option attributes. The row `<div>` takes the rest. */
export type ListboxOptionProps = SelectOptionProps

/** Props for {@link ListboxLabel}: the option's primary-text slot attributes. */
export type ListboxLabelProps = OptionLabelProps

/** Props for {@link ListboxText}: the attributes of the slot that stacks the label over the description. */
export type ListboxTextProps = OptionTextProps

/** Props for {@link ListboxDescription}: the option's supporting-text slot attributes. */
export type ListboxDescriptionProps = OptionDescriptionProps

const { Option, Label, Text, Description } = createSelectOption({
	slotPrefix: 'listbox',
	useSelection: useListboxContext,
})

/** Supporting secondary text for a {@link ListboxOption}. */
export const ListboxDescription = Description

/** Primary text label for a {@link ListboxOption}. */
export const ListboxLabel = Label

/** Selectable option within a {@link Listbox}, carrying the value selected when activated and reflecting checked/active state from listbox context. */
export const ListboxOption = Option

/** Stacks a {@link ListboxLabel} over a {@link ListboxDescription}. Without it, the description sits beside the label. */
export const ListboxText = Text
