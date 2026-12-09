import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/stepper'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link StepperDescription}: native `<span>` attributes. */
export type StepperDescriptionProps = ComponentProps<'span'>

/**
 * Secondary supporting text beneath a {@link StepperTitle}. A styled `<span>` slot carrying `data-slot="stepper-description"`.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const StepperDescription = createSlot('span', 'stepper-description', k().description)
