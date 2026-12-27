import { getOrCompute } from '../../utilities/get-or-compute'
import { DAY, HOUR, MINUTE, MONTH, SECOND, WEEK, YEAR } from '../../utilities/time-units'

type Unit = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year'

// `Intl.RelativeTimeFormat` construction is expensive; the cache holds one instance per locale and `numeric` mode.
const relativeTimeFormatCache = new Map<string, Intl.RelativeTimeFormat>()

function getFormatter(locale: string | undefined, numeric: 'always' | 'auto') {
	return getOrCompute(
		relativeTimeFormatCache,
		`${numeric}:${locale ?? ''}`,
		() => new Intl.RelativeTimeFormat(locale, { numeric }),
	)
}

type UnitStep = { unit: Unit; ms: number; rollover: number }

// A year has no rollover, so it is the last step.
const YEAR_STEP: UnitStep = { unit: 'year', ms: YEAR, rollover: Number.POSITIVE_INFINITY }

// Each unit's rollover is the rounded magnitude at which it becomes the next
// unit up. Bucketing on the *rounded* value (not the raw lower edge) keeps a
// value that rounds up from announcing "60 seconds"/"24 hours"/"7 days" ago.
const UNIT_STEPS: readonly UnitStep[] = [
	{ unit: 'second', ms: SECOND, rollover: 60 },
	{ unit: 'minute', ms: MINUTE, rollover: 60 },
	{ unit: 'hour', ms: HOUR, rollover: 24 },
	{ unit: 'day', ms: DAY, rollover: 7 },
	{ unit: 'week', ms: WEEK, rollover: Math.round(MONTH / WEEK) },
	{ unit: 'month', ms: MONTH, rollover: 12 },
	YEAR_STEP,
]

/** The index in {@link UNIT_STEPS} of the unit that writes an age of `absMs`. */
function stepIndex(absMs: number): number {
	const index = UNIT_STEPS.findIndex(({ ms, rollover }) => Math.round(absMs / ms) < rollover)

	// The year step's rollover is Infinity, so the search always finds a step.
	return index === -1 ? UNIT_STEPS.length - 1 : index
}

/**
 * The relative text of an age, such as "5 minutes ago": the rounded magnitude
 * in the unit of the age, signed by `diffMs`. An age that rounds to zero is
 * "now". Each other text has its count, such as "1 day ago" and not
 * "yesterday", because an age does not tell the calendar day, month, or year.
 *
 * @param locale - The locale of the text, or `undefined` for the default of the runtime.
 * @param diffMs - The age in milliseconds, negative for the past.
 * @internal
 */
export function formatTimeAgo(locale: string | undefined, diffMs: number): string {
	const { unit, ms } = UNIT_STEPS[stepIndex(Math.abs(diffMs))] ?? YEAR_STEP

	// The signed value rounds, so half a unit in the past rounds toward now.
	const count = Math.round(diffMs / ms)

	return getFormatter(locale, count === 0 ? 'auto' : 'always').format(count, unit)
}

/** The ages, in milliseconds and with no sign, of each count of the step at `index`. */
function stepAges(index: number, count: number): number[] {
	const step = UNIT_STEPS[index]

	if (step === undefined) return []

	// A year has no rollover, so it takes each count with as many digits as `count`.
	const last = Number.isFinite(step.rollover)
		? step.rollover - 1
		: 10 ** String(Math.max(count, 1)).length - 1

	const first = index === 0 ? 0 : 1

	return Array.from({ length: last - first + 1 }, (_, offset) => (first + offset) * step.ms)
}

/**
 * The ages of each text that an age of `diffMs` can show before its width
 * changes unit: each count of its unit, and each count of the next unit in the
 * direction of time. A past age grows into a coarser unit, and a future age
 * shrinks into a finer unit. An age that rounds to zero, or a future age of
 * seconds, can pass now, so it takes both signs.
 *
 * @param diffMs - The age in milliseconds, negative for the past.
 * @returns The signed ages, in milliseconds.
 * @internal
 */
export function sizerAges(diffMs: number): number[] {
	const absMs = Math.abs(diffMs)

	const index = stepIndex(absMs)

	const count = Math.round(absMs / (UNIT_STEPS[index]?.ms ?? SECOND))

	// A future age of seconds can pass now before the mount.
	if (index === 0 && (count === 0 || diffMs > 0)) {
		const ages = [...stepAges(0, 0), ...stepAges(1, 0)]

		return [...ages.map((age) => -age), ...ages]
	}

	const sign = diffMs > 0 ? 1 : -1

	const next = sign < 0 ? index + 1 : index - 1

	return [...stepAges(index, count), ...stepAges(next, 0)].map((age) => sign * age)
}
