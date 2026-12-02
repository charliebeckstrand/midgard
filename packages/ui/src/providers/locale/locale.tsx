'use client'

import { type ReactNode, useDeferredValue, useMemo } from 'react'
import { type TextDirection, useDirectionScope } from '../../primitives/direction/context'
import { Direction } from '../../primitives/direction/direction'
import { IntlProvider } from '../../primitives/intl/intl-provider'
import type { IntlCatalogs } from '../../primitives/intl/types'
import { writeChoice } from '../../utilities/stored-choice'
import {
	LocaleChoiceContext,
	type LocaleChoiceValue,
	type LocaleConfig,
	LocaleContext,
	useLocale,
	useLocaleChoice,
} from './context'
import { localeChoice } from './locale-choice'
import { localeDirection } from './locale-direction'
import { useStoredLocale } from './use-stored-locale'

/**
 * Props for {@link LocaleProvider}: the {@link LocaleConfig} defaults to
 * broadcast, the optional `locales` that the reader can choose from, the
 * optional `dir` of the region, plus `children`.
 */
export type LocaleProviderProps = LocaleConfig & {
	/**
	 * The locales that the reader can choose from, as BCP 47 tags. With it, the
	 * provider stores the choice of the reader, and `AppearanceLanguageField`
	 * shows a Language picker. The stored locale replaces `locale` after hydration.
	 *
	 * The first choice is System. It takes the locale that matches the languages
	 * of the browser, else the locale of the server render. The server render and
	 * the hydration render use `locale`. With no `locale`, they use the locale of
	 * the enclosing provider, else the first entry of `locales`.
	 *
	 * Set it on the provider at the root of the app. All the providers with
	 * `locales` share one stored choice, so a nested provider with the same
	 * `locales` follows the choice of the root. A server can render such a nested
	 * provider in the locale of a request.
	 */
	locales?: readonly [string, ...string[]]
	/**
	 * The text direction of the region. A wrapper element writes it as `dir`,
	 * and the provider opens a direction scope at the same value. So a dialog,
	 * a menu, or a panel that the region opens lays out in that direction,
	 * although it portals out of the region.
	 *
	 * Omit it to take the direction of the script of the locale: `rtl` for a
	 * locale such as `ar` or `he`, else `ltr`. The server knows the locale, so
	 * the server render and the hydration render agree. A provider with a fixed
	 * `locale` adds the element only when that direction is not the direction
	 * of the enclosing region. A provider with `locales` always adds it, so a
	 * change of direction does not mount the subtree again. A provider that
	 * sets neither keeps the direction of the enclosing region.
	 *
	 * @defaultValue The direction of the script of the locale when the provider
	 * sets `locale` or `locales`, else the direction of the enclosing region.
	 */
	dir?: TextDirection
	/**
	 * The translated messages of an app or a package, by language subtag and
	 * then by message id. They merge over the catalogs of ui and over the
	 * catalogs of each enclosing provider, so a nested provider adds to them. A
	 * message with the same id as an outer message replaces it.
	 *
	 * A language can give a loader in place of its messages, such as
	 * `() => import('./es.json')`. The loader runs when a provider first shows
	 * the language, so a page in another language loads none of them.
	 *
	 * Give a constant of a module, not an object that each render builds: the
	 * provider keeps one intl for each catalog object, and a new object makes a
	 * new intl. An object that each render builds with a loader in it is worse:
	 * each render makes a new loader, which has not loaded, so the provider
	 * suspends again at each render and never shows its subtree.
	 */
	catalogs?: IntlCatalogs
	children: ReactNode
}

/**
 * The direction of the scope that a provider opens, or `undefined` for no
 * scope. An explicit `dir` wins. Else the direction comes from the locale of
 * the provider, which the server knows, so the server render and the
 * hydration render agree.
 *
 * A provider with `locales` always opens a scope, because the reader can
 * change its locale. The wrapper then stays through a change of direction, and
 * the subtree does not mount again. A provider with a fixed `locale` opens a
 * scope only when the direction of the locale is not the enclosing direction,
 * so a region in the direction of its page adds no element.
 */
function scopeDirection(
	dir: TextDirection | undefined,
	shown: string | undefined,
	fixedLocale: boolean,
	choosable: boolean,
	outerDir: TextDirection,
): TextDirection | undefined {
	if (dir) return dir

	if (!shown) return undefined

	const localeDir = localeDirection(shown)

	if (choosable) return localeDir

	return fixedLocale && localeDir !== outerDir ? localeDir : undefined
}

/**
 * A provider of the locale and the `Intl` format defaults for the components
 * inside it. The defaults are the locale tag, the currency, the number and date
 * options, and the time zone. Explicit props on individual components still
 * win. The default number formats of charts, maps, PivotTable, grid aggregates,
 * and Odometer take its `locale`. The controls of ui also show their text in
 * the language of the `locale`.
 *
 * @remarks
 * The provider also gives the intl of its locale to the controls
 * of ui. A control shows its built-in text, such as the name of a Close button,
 * from the catalog of the language of the locale. {@link CATALOG_LOCALES}
 * lists the languages that ui has a catalog for. A language with no catalog,
 * and a message that a catalog does not have, show the English default. An
 * argument in such a default, such as `{count, number}`, takes the English
 * format. A value that a component formats itself follows the locale. The
 * catalog of a language loads when a provider first shows the language, and
 * the provider suspends until it loads. Thus the server render waits for the
 * catalog, the hydration render keeps the HTML of the server until it loads,
 * and a page in English loads no catalog. When the locale changes to a
 * language that has not loaded, the subtree keeps the old locale until it
 * loads. A prop that sets the text of a control still wins. An app or a
 * package gives the translations of its own messages through `catalogs`, and
 * reads them through `useIntl` from `ui/primitives/intl`.
 *
 * A nested provider overrides one field and leaves the rest of the enclosing
 * config alone. So a nested `<LocaleProvider currency="EUR">` keeps the outer
 * `locale` and `dateFormat` for its subtree rather than clearing them.
 *
 * On a page that renders on a server, set `locale` here or on each component.
 * With no locale, a component reads the runtime default of the side that
 * renders. The server and the browser can have different defaults, and the
 * hydration render then does not match the server markup.
 *
 * With `locales`, the reader chooses the locale. The choice persists in the
 * cookie {@link LOCALE_COOKIE}, with a copy in `localStorage`. The provider
 * reads the choice in the browser only, so the server render and the hydration
 * render use `locale`. A formatted value can thus change its text after
 * hydration, as a date does for the time zone, and the text of a control can
 * change its language. A server that renders per request can read the cookie
 * with {@link resolveRequestLocale}, and render a nested provider in the
 * locale of the reader. That provider agrees with the browser from the first
 * render.
 *
 * Set the direction of a region through `dir` here, not through a raw `dir`
 * attribute. A raw attribute is a DOM setting only, and a portaled surface
 * goes out of its subtree. A `dir` on the root element needs neither, because
 * every portal sits under the root. A provider with a `locale` or `locales`
 * takes the direction of its locale with no `dir`, and its scope also gives
 * the direction to the server render, which cannot read the root element.
 */
export function LocaleProvider({
	locale,
	locales,
	currency,
	numberFormat,
	dateFormat,
	timeZone,
	dir,
	catalogs,
	children,
}: LocaleProviderProps) {
	const outer = useLocale()

	const outerDir = useDirectionScope() ?? 'ltr'

	const outerChoice = useLocaleChoice()

	const stored = useStoredLocale(locales, locale ?? outer.locale ?? locales?.[0])

	// When the locale changes to a language whose translation has not loaded,
	// the subtree keeps the old locale until it loads (`IntlProvider`). The
	// formats and the text thus change together, and no text shows in English
	// first.
	const shown = useDeferredValue(stored.locale)

	// The memo reads the resolved fields, not the outer value. A nested provider
	// with its own locale thus keeps its value when only the outer locale
	// changes, as it does after hydration.
	const resolvedCurrency = currency ?? outer.currency

	const resolvedNumberFormat = numberFormat ?? outer.numberFormat

	const resolvedDateFormat = dateFormat ?? outer.dateFormat

	const resolvedTimeZone = timeZone ?? outer.timeZone

	const value = useMemo<LocaleConfig>(
		() => ({
			locale: shown,
			currency: resolvedCurrency,
			numberFormat: resolvedNumberFormat,
			dateFormat: resolvedDateFormat,
			timeZone: resolvedTimeZone,
		}),
		[shown, resolvedCurrency, resolvedNumberFormat, resolvedDateFormat, resolvedTimeZone],
	)

	const choice = useMemo<LocaleChoiceValue | null>(
		() =>
			locales
				? {
						choice: stored.choice,
						locales,
						setChoice: (next: string) => writeChoice(localeChoice(locales), next),
					}
				: null,
		[locales, stored.choice],
	)

	const scopeDir = scopeDirection(dir, shown, locale !== undefined, locales !== undefined, outerDir)

	const scoped = scopeDir ? (
		<span data-slot="locale" dir={scopeDir} className="contents">
			<Direction dir={scopeDir}>{children}</Direction>
		</span>
	) : (
		children
	)

	// A provider with no `locales` passes the outer choice through, so a picker
	// under a nested provider still edits the choice of the root.
	return (
		<LocaleChoiceContext value={choice ?? outerChoice}>
			<LocaleContext value={value}>
				<IntlProvider locale={shown} catalogs={catalogs}>
					{scoped}
				</IntlProvider>
			</LocaleContext>
		</LocaleChoiceContext>
	)
}
