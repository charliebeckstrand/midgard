'use client'

import { createContext } from '../../core/create-context'
import type { TextDirection } from '../../primitives/direction/context'

/**
 * App-wide `Intl` formatting defaults. Format-aware components (currency,
 * number, date, time, phone fields) read this when their own props are
 * unspecified. A single `<LocaleProvider>` at the app root configures the
 * whole tree.
 *
 * @remarks
 * Every field feeds an `Intl.*` formatter. The `locale` also selects the
 * catalog of the messages of ui, which `LocaleProvider` gives to the controls.
 */
export type LocaleConfig = {
	/**
	 * BCP 47 locale tag (e.g. `'en-US'`, `'fr-FR'`). On a page that renders on a
	 * server, set it, so the server markup and the client use the same locale.
	 */
	locale?: string
	/** ISO 4217 currency code (e.g. `'USD'`, `'EUR'`). */
	currency?: string
	/** Default options for `Intl.NumberFormat`-based components. */
	numberFormat?: Intl.NumberFormatOptions
	/** Default options for `Intl.DateTimeFormat`-based components. */
	dateFormat?: Intl.DateTimeFormatOptions
	/**
	 * IANA time zone (e.g. `'UTC'`, `'America/New_York'`) of each date whose
	 * format sets no zone. With no zone, a date is in the zone of the reader.
	 * `useDateFormat`, `DateTime`, and the dates of a chart read it. A date shows a skeleton until
	 * hydration, also with a set zone, because the date data of the server and
	 * of the browser give different text for some formats. A text from
	 * `formatDateText` in `ui/server` shows from the first paint in a
	 * `DateTime`, and in a `DatePicker` that reads the locale of the text.
	 *
	 * @defaultValue The zone of the reader.
	 */
	timeZone?: string
}

const locale = createContext<LocaleConfig>('Locale', { default: {} })

/** The {@link LocaleConfig} of the nearest `<LocaleProvider>`, which {@link useLocale} reads. */
export const LocaleContext = locale[0]

/**
 * Reads the ambient {@link LocaleConfig} from the nearest `<LocaleProvider>`; returns `{}` outside one.
 *
 * @remarks Outside a provider, a component with no `locale` prop takes the
 * runtime default of the side that renders. On a page that renders on a
 * server, the two sides can then disagree. Such a page sets a provider
 * `locale` or a component `locale`.
 */
export const useLocale = locale[1]

/**
 * The locale choice of the nearest `<LocaleProvider>` that has `locales`. The
 * Language picker of `AppearanceSettings` reads it.
 *
 * @internal
 */
export type LocaleChoiceContextValue = {
	/** The stored choice: `'system'`, or one of `locales`. */
	choice: string
	/** The locales that the reader can choose from. */
	locales: readonly string[]
	/** Stores a new choice. */
	setChoice: (choice: string) => void
}

/**
 * Reads the {@link LocaleChoiceContextValue} of the nearest `<LocaleProvider>` that
 * has `locales`; returns `null` outside one.
 *
 * @internal
 */
export const [LocaleChoiceContext, useLocaleChoice] =
	createContext<LocaleChoiceContextValue | null>('LocaleChoice', { default: null })

/**
 * A choice of the direction picker: `'system'` for the direction of the
 * provider (its `dir`, else the direction of its locale), or a direction.
 *
 * @internal
 */
export type DirectionChoice = 'system' | TextDirection

/**
 * The direction choice of the outermost `<LocaleProvider>`. The Direction
 * picker of `AppearanceSettings` reads it.
 *
 * @internal
 */
export type DirectionChoiceContextValue = {
	/** The choice. It is not stored, so a reload starts at `'system'`. */
	choice: DirectionChoice
	/** Sets a new choice. */
	setChoice: (choice: DirectionChoice) => void
}

/**
 * Reads the {@link DirectionChoiceContextValue} of the outermost `<LocaleProvider>`;
 * returns `null` outside one.
 *
 * @internal
 */
export const [DirectionChoiceContext, useDirectionChoice] =
	createContext<DirectionChoiceContextValue | null>('DirectionChoice', { default: null })
