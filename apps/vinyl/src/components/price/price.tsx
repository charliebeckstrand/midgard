'use client'

import { useIntl } from 'ui/primitives/intl'
import type { VinylRecord } from '../../types'

/** What the user paid, in the format of the language of the reader, such as `$18.00`. */
export function Price({
	price: { amount, currency },
}: {
	price: NonNullable<VinylRecord['price']>
}) {
	return useIntl().formatNumber(amount, { style: 'currency', currency })
}
