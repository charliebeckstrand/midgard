import type { ReactElement } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

import { Calendar } from '../../components/calendar'
import { CurrencyInput } from '../../components/currency-input'
import { BarChart } from '../../modules/chart/bar-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { LocaleProvider } from '../../providers/locale'
import { resolveLocale } from '../../utilities/resolve-locale'
import { attach, screen } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'
import '../setup/lazy-modules'

/**
 * Server markup that the client hydrates in a different runtime. The server and
 * the browser can have a different default locale and a different time zone,
 * and the library reads the runtime of the side that renders. A page that
 * renders on a server must set `locale` or a `LocaleProvider`. It must also
 * build each seed date from local parts. These cases pin that limit: with those
 * settings, the server markup and the hydration render agree.
 *
 * A worker thread keeps the zone that it started with, so a change of `TZ`
 * needs a fork. The suite also replaces `resolveLocale` with a module mock. So
 * it sits in `boundary/`, which the `integration` project runs on forks.
 */

// A page reads the runtime locale once in each process, and the server and the
// browser are two processes. This suite renders the two sides in one process,
// so the double reads the runtime locale at each call.
vi.mock('../../utilities/resolve-locale', () => ({
	resolveLocale: (locale?: string) => locale ?? new Intl.DateTimeFormat().resolvedOptions().locale,
}))

/**
 * The runtime locale of the client. It differs from `en-US` in the first day of
 * the week, in each label, and in the place of the currency symbol.
 */
const CLIENT_LOCALE = 'de-DE'

/**
 * Renders `element()` to server markup. Then `toClient` moves the process to the
 * runtime of the client, and the markup hydrates with a new `element()`. Each
 * side builds its own element, as a page does, so a seed date reads the zone of
 * its side.
 *
 * @returns Two spies. A text or a node mismatch reaches `onRecoverableError`,
 * and React logs an attribute mismatch to `consoleError`.
 */
function hydrateAcrossRuntimes(element: () => ReactElement, toClient: () => void) {
	const container = attach(serverMarkup(element()))

	toClient()

	const { onRecoverableError, consoleError } = hydrate(container, element())

	return { onRecoverableError, consoleError }
}

/** Gives the `Intl` date and number formatters the client locale as the default until the case ends. */
function toClientLocale(): void {
	const { DateTimeFormat, NumberFormat } = Intl

	class ClientDateTimeFormat extends DateTimeFormat {
		constructor(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
			super(locales ?? CLIENT_LOCALE, options)
		}
	}

	class ClientNumberFormat extends NumberFormat {
		constructor(locales?: Intl.LocalesArgument, options?: Intl.NumberFormatOptions) {
			super(locales ?? CLIENT_LOCALE, options)
		}
	}

	Intl.DateTimeFormat = ClientDateTimeFormat as typeof Intl.DateTimeFormat

	Intl.NumberFormat = ClientNumberFormat as typeof Intl.NumberFormat

	onTestFinished(() => {
		Intl.DateTimeFormat = DateTimeFormat

		Intl.NumberFormat = NumberFormat
	})

	// A case that keeps the locale of the server passes with no setting, so it
	// must fail here.
	expect(resolveLocale(), 'the runtime locale did not change').toBe(CLIENT_LOCALE)
}

/** Moves the process from UTC to Los Angeles. The setup restores the zone after the case. */
function toLosAngeles(): void {
	vi.stubEnv('TZ', 'America/Los_Angeles')

	// A case that stays in UTC passes on any seed, so it must fail here.
	expect(new Date(2026, 0, 1).getTimezoneOffset(), 'the zone change took no effect').toBe(480)
}

describe('server markup across a runtime-locale difference', () => {
	it.each([
		['a `locale`', () => <Calendar locale="en-US" value={new Date(2025, 6, 1)} />],
		[
			'a `LocaleProvider`',
			() => (
				<LocaleProvider locale="en-US">
					<Calendar value={new Date(2025, 6, 1)} />
				</LocaleProvider>
			),
		],
	])('hydrates a calendar in %s with no mismatch', (_, element) => {
		const { onRecoverableError, consoleError } = hydrateAcrossRuntimes(element, toClientLocale)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(screen.getByRole('listbox', { name: 'July 2025' })).toBeInTheDocument()

		expect(screen.getByRole('option', { selected: true })).toHaveAccessibleName(
			'Tuesday, July 1, 2025',
		)
	})

	it.each([
		['a `locale`', () => <CurrencyInput aria-label="Price" locale="en-US" value={1234.5} />],
		[
			'a `LocaleProvider`',
			() => (
				<LocaleProvider locale="en-US">
					<CurrencyInput aria-label="Price" value={1234.5} />
				</LocaleProvider>
			),
		],
	])('hydrates a currency field in %s with no mismatch', (_, element) => {
		const { onRecoverableError, consoleError } = hydrateAcrossRuntimes(element, toClientLocale)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(screen.getByRole('textbox', { name: 'Price' })).toHaveValue('1,234.50')

		expect(screen.getByRole('textbox', { name: 'Price' })).toHaveAccessibleDescription('$')
	})
})

describe('calendar server markup across a zone difference', () => {
	it.each([
		['value', () => <Calendar value={new Date(2025, 6, 1)} />],
		['defaultValue', () => <Calendar defaultValue={new Date(2025, 6, 1)} />],
	])('hydrates a %s from local parts on the first of the month with no mismatch', (_, element) => {
		const { onRecoverableError, consoleError } = hydrateAcrossRuntimes(element, toLosAngeles)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(screen.getByRole('listbox', { name: 'July 2025' })).toBeInTheDocument()

		expect(screen.getAllByRole('option')).toHaveLength(31)

		expect(screen.getByRole('option', { selected: true })).toHaveAccessibleName(
			'Tuesday, July 1, 2025',
		)
	})
})

describe('chart server markup across a zone difference', () => {
	const DAYS = [1, 2, 3, 4]

	// Each shape of a date reads the same calendar days on the two sides.
	const SHAPES = {
		'day strings': () => DAYS.map((day) => `2026-01-0${day}`),
		'wall times': () => DAYS.map((day) => `2026-01-0${day}T09:30`),
		'dates from local parts': () => DAYS.map((day) => new Date(2026, 0, day)),
	}

	const chart = (dates: () => (string | Date)[]) => ({
		'aria-label': 'Orders',
		data: dates().map((day, index) => ({ day, orders: 100 + index * 37 })),
		series: [{ xKey: 'day', yKey: 'orders' }] as [{ xKey: 'day'; yKey: 'orders' }],
	})

	function expectAgreement(element: () => ReactElement) {
		const { onRecoverableError, consoleError } = hydrateAcrossRuntimes(element, toLosAngeles)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()
	}

	// Two hours into each day in UTC is the day before in Los Angeles, so the
	// first date moves to the year before.
	const INSTANTS = () => DAYS.map((day) => new Date(Date.UTC(2026, 0, day, 2)))

	it.each(Object.entries({ ...SHAPES, instants: INSTANTS }))(
		'hydrates horizontal categories of %s with no mismatch',
		(_, dates) => {
			expectAgreement(() => <BarChart {...chart(dates)} orientation="horizontal" />)
		},
	)

	it('hydrates date categories in another runtime locale with no mismatch', () => {
		const { onRecoverableError, consoleError } = hydrateAcrossRuntimes(
			() => <BarChart {...chart(SHAPES['day strings'])} orientation="horizontal" />,
			toClientLocale,
		)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()
	})

	it.each(['horizontal', 'vertical'] as const)(
		'hydrates %s date categories in the year after the server render with no mismatch',
		(orientation) => {
			const element = () => (
				<LocaleProvider locale="en-US" timeZone="UTC">
					<BarChart {...chart(SHAPES['day strings'])} orientation={orientation} />
				</LocaleProvider>
			)

			vi.useFakeTimers({ now: Date.UTC(2026, 11, 20), toFake: ['Date'] })

			onTestFinished(() => {
				vi.useRealTimers()
			})

			const { onRecoverableError, consoleError } = hydrateAcrossRuntimes(element, () => {
				vi.setSystemTime(Date.UTC(2027, 0, 5))
			})

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()
		},
	)

	it.each(Object.entries(SHAPES))('hydrates a time axis of %s with no mismatch', (_, dates) => {
		expectAgreement(() => <LineChart {...chart(dates)} axes={{ x: { type: 'time' } }} />)
	})
})
