import type { IntlShape } from '../../primitives/intl/types'

/**
 * The time `seconds` as a clock, in the digits of the locale: `m:ss`, or
 * `h:mm:ss` when `hours` is true. A time that is not a finite number shows as
 * zero. Give the times of one audio the same `hours`, so that they line up.
 *
 * @internal
 */
export function formatClock(intl: IntlShape, seconds: number, hours: boolean): string {
	const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0

	const minutes = Math.floor(whole / 60)

	const pad = (value: number) => intl.formatNumber(value, { minimumIntegerDigits: 2 })

	if (hours)
		return `${intl.formatNumber(Math.floor(whole / 3600))}:${pad(minutes % 60)}:${pad(whole % 60)}`

	return `${intl.formatNumber(minutes)}:${pad(whole % 60)}`
}
