import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/fieldset'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link Legend}: the native `<legend>` attributes plus `className`. */
export type LegendProps = ComponentProps<'legend'>

/**
 * Caption for a `<Fieldset>`, rendered as a native `<legend>` that names the
 * group for assistive tech.
 *
 * @remarks Static leaf: renders in React Server Components. Its text takes the
 * step of the nearest density scope, as the Label does.
 */
export const Legend = createSlot('legend', 'legend', k().legend)
