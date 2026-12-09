import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/stepper'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link StepperTitle}: native `<span>` attributes. */
export type StepperTitleProps = ComponentProps<'span'>

/**
 * The primary label of a {@link StepperStep}. A styled `<span>` slot with `data-slot="stepper-title"`. The row of
 * the stepper projects its axis onto it. The list of an interactive row gives it the current color, and an enabled
 * step button gives it the hover color.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const StepperTitle = createSlot('span', 'stepper-title', k().title)
