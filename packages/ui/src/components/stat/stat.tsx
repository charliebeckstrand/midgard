import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/stat'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link Stat}: an optional `className` plus `<div>` attributes. */
export type StatProps = ComponentProps<'div'>

/**
 * A metric with its label, value, change, and description. It is a full-height
 * flex column that stacks `<StatLabel>`, `<StatValue>`, `<StatDelta>`, and
 * `<StatDescription>` children with consistent spacing. Holds no value of its
 * own; arrange the sub-parts to taste. Mirror its tree with the matching
 * `*Skeleton` parts while loading.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const Stat = createSlot('div', 'stat', k().base)
