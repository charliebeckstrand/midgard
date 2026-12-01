import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/description-list'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link DescriptionDetails}: native `<dd>` attributes. */
export type DescriptionDetailsProps = ComponentProps<'dd'>

/**
 * Details cell (`<dd>`) for a `<DescriptionList>` term/details pair. Carries text styling only;
 * the parent `<DescriptionList>` projects the orientation layout onto it.
 *
 * @remarks
 * Static leaf with no client boundary: renders in React Server Components.
 */
export const DescriptionDetails = createSlot('dd', 'dl-details', k().details)
