'use client'

import { useLocale } from '../../providers/locale/context'
import { fractionFormat } from '../../utilities/format-number'

/** Props for {@link PivotTableValue}: the number to write. */
type PivotTableValueProps = {
	/** The value of a cell or a total. */
	value: number
}

/**
 * The client leaf of a {@link PivotTable} cell with no `formatValue`. It writes
 * `value` with up to two fraction digits, in the locale of the nearest
 * `LocaleProvider`. The server render reads the same locale, so the text does
 * not change at hydration.
 *
 * @internal
 */
export function PivotTableValue({ value }: PivotTableValueProps) {
	const { locale } = useLocale()

	return fractionFormat(locale)(value)
}
