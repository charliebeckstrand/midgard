'use client'

import { useIntl } from 'ui/primitives/intl'
import type { VinylRecord } from '../../types'

/** Props for {@link Price}. */
export type PriceProps = { price: NonNullable<VinylRecord['price']> }

/** What the user paid, in the format of the language of the reader, such as `$18.00`. */
export function Price({ price: { amount, currency } }: PriceProps) {
	return useIntl().formatNumber(amount, { style: 'currency', currency })
}
