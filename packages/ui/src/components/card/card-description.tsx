import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/card'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link CardDescription}: native `<p>` attributes. */
export type CardDescriptionProps = ComponentProps<'p'>

/**
 * Muted supporting copy for a card, typically paired with `<CardTitle>` in a
 * header. Static leaf: renders in React Server Components.
 */
export const CardDescription = createSlot('p', 'card-description', k().description)
