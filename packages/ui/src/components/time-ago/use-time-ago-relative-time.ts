'use client'

import { useEffect, useMemo, useState } from 'react'
import { clamp } from '../../utilities/clamp'
import { DAY, HOUR, MAX_TIMEOUT, MINUTE, SECOND, WEEK } from '../../utilities/time-units'
import { subscribeTick } from './time-ago-ticker'
import { formatTimeAgo } from './time-ago-units'

function adaptiveInterval(absMs: number) {
	if (absMs < MINUTE) return 5 * SECOND

	if (absMs < HOUR) return 30 * SECOND

	if (absMs < DAY) return MINUTE

	if (absMs < WEEK) return HOUR

	return DAY
}

/**
 * Floor for an explicit numeric interval. `setInterval(fn, 0)` fires
 * continuously, and relative text never needs a refresh faster than a quarter
 * second.
 * @internal
 */
export const MIN_REFRESH_MS = 250

/**
 * Resolves the timer delay for `interval`. `'auto'` and a value that is not a
 * number, such as `NaN`, step with the age of the timestamp. A number clamps to
 * the range from {@link MIN_REFRESH_MS} to {@link MAX_TIMEOUT}, so
 * `Infinity` refreshes at the maximum delay.
 * @internal
 */
export function resolveRefreshInterval(interval: number | 'auto', absMs: number): number {
	if (typeof interval !== 'number' || Number.isNaN(interval)) return adaptiveInterval(absMs)

	return clamp(interval, MIN_REFRESH_MS, MAX_TIMEOUT)
}

type RelativeTimeOptions = {
	value: Date | string | number
	/** Makes the text in place of the default `Intl.RelativeTimeFormat` output. */
	formatValue?: (diffMs: number, now: Date, then: Date) => string
	/** Locale for the default formatter. */
	locale?: string
	/**
	 * Refresh cadence in ms, or `'auto'` to step coarser as the timestamp ages.
	 * A number clamps to the range from {@link MIN_REFRESH_MS} to
	 * {@link MAX_TIMEOUT}. `NaN` steps the same as `'auto'`.
	 */
	interval?: number | 'auto'
	/** The text that the server wrote, which shows until the mount in place of the skeleton. */
	serverText?: string
}

type RelativeTimeResult = {
	/** The parsed target date. */
	then: Date
	/** Whether `value` parsed to a real timestamp. */
	valid: boolean
	/**
	 * Whether the text of a valid date waits for the clock of the reader. It is
	 * `true` on the server and in the hydration render, and `false` after the
	 * mount, with a server text, and for an invalid date.
	 */
	pending: boolean
	/**
	 * The relative text. Before the mount, it is `serverText`, or empty without
	 * one. It is empty for an invalid date.
	 */
	text: string
}

/**
 * Resolves a relative-time string for {@link TimeAgo}. It re-renders on a
 * refresh cadence that steps coarser as the timestamp ages, or on a fixed
 * `interval`.
 *
 * @returns The parsed date, a validity flag, a pending flag, and the formatted relative text.
 * @remarks
 * Client-only clock. `clock` is `null` until a post-mount effect establishes it.
 * The first render on both server and client therefore emits `serverText`, or
 * an empty `text` without one, so hydration matches. Picks the display unit
 * by the rounded magnitude, caches one `Intl.RelativeTimeFormat` per locale,
 * and clamps an explicit `interval` with {@link resolveRefreshInterval}.
 * A `value` of another instant sets the clock before React commits it, so its
 * first text does not read the clock of the tick before.
 * @internal
 */
export function useTimeAgoRelativeTime({
	value,
	formatValue,
	locale,
	interval = 'auto',
	serverText,
}: RelativeTimeOptions): RelativeTimeResult {
	// Client-only clock: null until mount. The first render (server and client)
	// writes no relative text of its own, so hydration matches.
	const [clock, setClock] = useState<Date | null>(null)

	const then = useMemo(() => (value instanceof Date ? value : new Date(value)), [value])

	const instant = then.getTime()

	const valid = !Number.isNaN(instant)

	const [prevInstant, setPrevInstant] = useState(instant)

	// `Object.is`, because an invalid date gives `NaN`, which does not equal itself.
	const changed = !Object.is(instant, prevInstant)

	// An updater reads the time. The React Compiler keeps the result of a
	// `new Date()` in the render, so each later change gets the first time.
	if (changed) {
		setPrevInstant(instant)

		setClock(() => new Date())
	}

	// React renders again with the new clock before it commits, so this render
	// gives no age from the old one to `formatValue`.
	const now = changed ? null : clock

	const diffMs = valid && now ? instant - now.getTime() : 0

	const absMs = Math.abs(diffMs)

	const intervalMs = resolveRefreshInterval(interval, absMs)

	useEffect(() => {
		if (!valid) return

		// Establishes the clock after mount, then refreshes on the computed cadence
		// through a shared per-cadence ticker (one timer for every same-cadence
		// TimeAgo on the page, paused while the tab is hidden).
		setClock(new Date())

		return subscribeTick(intervalMs, () => setClock(new Date()))
	}, [intervalMs, valid])

	if (!valid) return { then, valid, pending: false, text: '' }

	if (now === null) {
		return serverText === undefined
			? { then, valid, pending: true, text: '' }
			: { then, valid, pending: false, text: serverText }
	}

	const text = formatValue ? formatValue(diffMs, now, then) : formatTimeAgo(locale, diffMs)

	return { then, valid, pending: false, text }
}
