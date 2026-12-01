import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/description-list'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link DescriptionTerm}: native `<dt>` attributes. */
export type DescriptionTermProps = ComponentProps<'dt'>

/**
 * Term cell (`<dt>`) for a `<DescriptionList>` term/details pair. Carries text styling only;
 * the parent `<DescriptionList>` projects the orientation layout onto it.
 *
 * @remarks
 * Static leaf with no client boundary: renders in React Server Components.
 */
export const DescriptionTerm = createSlot('dt', 'dl-term', k().term)
