'use client'

import { Odometer } from 'ui/odometer'
import { useIntl } from 'ui/primitives/intl'
import { percentText } from '../../utilities/race-math'

/** Props for {@link PercentOdometer}. */
export type PercentOdometerProps = {
	/** The share, from 0 to 100. */
	value: number
	/** The digits after the decimal point. */
	digits: number
	/**
	 * How the last digit rounds, as in `Intl.NumberFormat`. The percent
	 * reporting gives `trunc`, so that a count short of 100 never shows `100%`.
	 */
	roundingMode?: Intl.NumberFormatOptions['roundingMode']
	className?: string
}

/**
 * A share as text in the locale of the app (`en`), such as `59.0%`. When the
 * share changes, the number rolls to the new share. Under reduced motion, it
 * goes to the new share with no roll.
 */
export function PercentOdometer({ value, digits, roundingMode, className }: PercentOdometerProps) {
	const intl = useIntl()

	return (
		<Odometer
			value={value}
			formatValue={(next) => percentText(intl.formatNumber, next, digits, roundingMode)}
			className={className}
		/>
	)
}
