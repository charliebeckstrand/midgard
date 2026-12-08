import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Listbox, ListboxOption } from '../../components/listbox'
import type { IntlShape } from '../../primitives/intl'
import { defineMessages, useIntl } from '../../primitives/intl'
import { LocaleProvider, resolveRequestLocale, useLocale } from '../../providers/locale'
import { localeChoice, matchLocale } from '../../providers/locale/locale-choice'
import { writeChoice } from '../../utilities/stored-choice'
import { act, attach, clearCookies, deferred, renderUI, screen } from '../helpers'

// The English locales, with the default first.
const LOCALES = ['en-US', 'en-GB', 'en-CA', 'en-AU'] as const

/** Makes the browser report `languages` as the languages of the reader. */
function stubLanguages(languages: string[]) {
	vi.spyOn(Navigator.prototype, 'languages', 'get').mockReturnValue(languages)
}

function LocaleProbe() {
	const config = useLocale()

	return (
		<>
			<span data-testid="locale">{config.locale ?? ''}</span>
			<span data-testid="currency">{config.currency ?? ''}</span>
			<span data-testid="numberFormat">{config.numberFormat?.style ?? ''}</span>
			<span data-testid="dateFormat">{config.dateFormat?.dateStyle ?? ''}</span>
			<span data-testid="timeZone">{config.timeZone ?? ''}</span>
		</>
	)
}

describe('LocaleProvider', () => {
	// The wrapper of the scope stays at each direction, so the subtree keeps
	// its state when the locale changes direction.
	it('keeps the subtree mounted when the locale changes direction', () => {
		const { rerender } = renderUI(
			<LocaleProvider locale="en-US">
				<input aria-label="Note" defaultValue="Draft" />
			</LocaleProvider>,
		)

		const input = screen.getByRole('textbox', { name: 'Note' })

		expect(input.closest('[data-slot="locale"]')).toHaveAttribute('dir', 'ltr')

		rerender(
			<LocaleProvider locale="ar-EG">
				<input aria-label="Note" defaultValue="Draft" />
			</LocaleProvider>,
		)

		expect(screen.getByRole('textbox', { name: 'Note' })).toBe(input)

		expect(input.closest('[data-slot="locale"]')).toHaveAttribute('dir', 'rtl')
	})

	it('broadcasts the configured locale through useLocale()', () => {
		renderUI(
			<LocaleProvider
				locale="fr-FR"
				currency="EUR"
				numberFormat={{ style: 'percent' }}
				dateFormat={{ dateStyle: 'long' }}
			>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('fr-FR')

		expect(screen.getByTestId('currency')).toHaveTextContent('EUR')

		expect(screen.getByTestId('numberFormat')).toHaveTextContent('percent')

		expect(screen.getByTestId('dateFormat')).toHaveTextContent('long')
	})

	it('folds a nested provider over the enclosing config rather than replacing it', () => {
		renderUI(
			<LocaleProvider locale="fr-FR" dateFormat={{ dateStyle: 'long' }} timeZone="Asia/Tokyo">
				<LocaleProvider currency="EUR">
					<LocaleProbe />
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(screen.getByTestId('currency')).toHaveTextContent('EUR')

		expect(screen.getByTestId('locale')).toHaveTextContent('fr-FR')

		expect(screen.getByTestId('dateFormat')).toHaveTextContent('long')

		expect(screen.getByTestId('timeZone')).toHaveTextContent('Asia/Tokyo')
	})

	it('falls back to an empty config when no provider wraps the consumer', () => {
		renderUI(<LocaleProbe />)

		expect(screen.getByTestId('locale')).toHaveTextContent('')

		expect(screen.getByTestId('currency')).toHaveTextContent('')
	})
})

describe('LocaleProvider with locales', () => {
	it('resolves System to the locale that matches the languages of the browser', () => {
		stubLanguages(['en-AU', 'en'])

		renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('en-AU')
	})

	it('resolves System to the default locale when no language of the browser matches', () => {
		stubLanguages(['fr-FR', 'de'])

		renderUI(
			<LocaleProvider locale="en-GB" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('en-GB')
	})

	it('takes the stored locale, and ignores a stored value outside the locales', () => {
		stubLanguages(['en-CA'])

		localStorage.setItem('locale', 'en-GB')

		const { unmount } = renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('en-GB')

		unmount()

		// The first render wrote the stored choice to the cookie. Remove it, so the
		// second render reads the storage alone.
		clearCookies()

		localStorage.setItem('locale', 'fr-FR')

		renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('en-CA')
	})

	it('renders the server markup in the default locale', () => {
		localStorage.setItem('locale', 'en-GB')

		const markup = renderToString(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(markup).toContain('en-US')

		expect(markup).not.toContain('en-GB')
	})

	it('falls back to the first locale with no locale of its own', () => {
		stubLanguages(['fr-FR'])

		renderUI(
			<LocaleProvider locales={['en-CA', 'en-US']}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('en-CA')
	})

	it('follows a choice from another tab', () => {
		renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		act(() => {
			localStorage.setItem('locale', 'en-AU')

			window.dispatchEvent(new StorageEvent('storage', { key: 'locale' }))
		})

		expect(screen.getByTestId('locale')).toHaveTextContent('en-AU')
	})

	it('gives the stored locale to a nested provider, and lets a nested locale win', () => {
		localStorage.setItem('locale', 'en-GB')

		renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProvider currency="EUR">
					<LocaleProbe />
				</LocaleProvider>
				<LocaleProvider locale="fr-FR">
					<span data-testid="nested">
						<NestedLocale />
					</span>
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('en-GB')

		expect(screen.getByTestId('nested')).toHaveTextContent('fr-FR')
	})

	it('reads no stored locale without locales', () => {
		localStorage.setItem('locale', 'en-GB')

		renderUI(
			<LocaleProvider locale="fr-FR">
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('fr-FR')
	})
})

/** Writes the locale tag of the nearest provider. */
function NestedLocale() {
	return <>{useLocale().locale}</>
}

describe('matchLocale', () => {
	it('takes the first preferred language that a locale has', () => {
		expect(matchLocale(['fr-FR', 'en-AU', 'en-GB'], LOCALES)).toBe('en-AU')
	})

	it('prefers a tag of the same language that the reader also prefers', () => {
		expect(matchLocale(['en-NZ', 'en-GB'], LOCALES)).toBe('en-GB')
	})

	it('takes the first locale of the language when no tag matches', () => {
		expect(matchLocale(['en'], LOCALES)).toBe('en-US')

		expect(matchLocale(['en-NZ'], LOCALES)).toBe('en-US')
	})

	it('compares the tags without case', () => {
		expect(matchLocale(['EN-gb'], LOCALES)).toBe('en-GB')
	})

	it('returns undefined when no locale has a preferred language', () => {
		expect(matchLocale(['fr-FR', 'de'], LOCALES)).toBeUndefined()

		expect(matchLocale([], LOCALES)).toBeUndefined()
	})
})

/** A listbox with no value, which shows its placeholder. */
function EmptyListbox() {
	return (
		<Listbox aria-label="Fruit">
			<ListboxOption value="apple">Apple</ListboxOption>
		</Listbox>
	)
}

/** The trigger of the listbox, which shows the placeholder or the value. */
const fruit = () => screen.getByRole('combobox', { name: 'Fruit' })

describe('LocaleProvider messages', () => {
	// ui has no translation, so each locale shows its English defaults.
	it.each(['es-MX', 'fr-FR'])('shows the English defaults of ui for %s', (locale) => {
		renderUI(
			<LocaleProvider locale={locale}>
				<EmptyListbox />
			</LocaleProvider>,
		)

		expect(fruit()).toHaveTextContent('Select')
	})

	it('shows the English defaults with no provider', () => {
		renderUI(<EmptyListbox />)

		expect(fruit()).toHaveTextContent('Select')
	})

	it('lets a nested locale set the language of its region', () => {
		renderUI(
			<LocaleProvider locale="es-ES">
				<LocaleProvider locale="en-US">
					<EmptyListbox />
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(fruit()).toHaveTextContent('Select')
	})
})

// The messages of a test app, defined as an app defines its own.
const appMessages = defineMessages({
	greeting: {
		id: 'test.greeting',
		defaultMessage: 'Hello',
		description: 'The greeting of a test app.',
	},
	farewell: {
		id: 'test.farewell',
		defaultMessage: 'Goodbye',
		description: 'The farewell of a test app.',
	},
})

// A count of the test app, which the plural rules of the language word.
const countMessage = defineMessages<{ fruits: { count: number } }>({
	fruits: {
		id: 'test.fruits',
		defaultMessage: '{count, plural, one {# fruit} other {# fruits}}',
		description: 'A count of fruit in a test app.',
	},
})

// The catalogs of the test app, as a module constant.
const appCatalogs = {
	es: {
		'test.greeting': 'Hola',
		'test.fruits': '{count, plural, one {# fruta} other {# frutas}}',
	},
}

/** Shows the messages of the test app in the language of the nearest provider. */
function AppText({ count = 4 }: { count?: number }) {
	const intl = useIntl()

	return (
		<>
			<span data-testid="greeting">{intl.formatMessage(appMessages.greeting)}</span>
			<span data-testid="farewell">{intl.formatMessage(appMessages.farewell)}</span>
			<span data-testid="fruits">{intl.formatMessage(countMessage.fruits, { count })}</span>
		</>
	)
}

const greeting = () => screen.getByTestId('greeting')

const farewell = () => screen.getByTestId('farewell')

const fruits = () => screen.getByTestId('fruits')

describe('LocaleProvider catalogs', () => {
	it('shows a message of an app in the language of the locale, beside the English of ui', () => {
		renderUI(
			<LocaleProvider locale="es-ES" catalogs={appCatalogs}>
				<AppText />
				<EmptyListbox />
			</LocaleProvider>,
		)

		expect(greeting()).toHaveTextContent('Hola')

		expect(fruit()).toHaveTextContent('Select')
	})

	it('words a count with the plural rules of the language', () => {
		renderUI(
			<LocaleProvider locale="es-ES" catalogs={appCatalogs}>
				<AppText count={1} />
			</LocaleProvider>,
		)

		expect(fruits()).toHaveTextContent('1 fruta')
	})

	it('follows the stored locale to its language', () => {
		localStorage.setItem('locale', 'es-ES')

		renderUI(
			<LocaleProvider locale="en-US" locales={['en-US', 'es-ES']} catalogs={appCatalogs}>
				<AppText />
			</LocaleProvider>,
		)

		expect(greeting()).toHaveTextContent('Hola')

		expect(fruits()).toHaveTextContent('4 frutas')
	})

	it('shows the English default of a message that the catalog does not have', () => {
		renderUI(
			<LocaleProvider locale="es-ES" catalogs={appCatalogs}>
				<AppText />
			</LocaleProvider>,
		)

		expect(farewell()).toHaveTextContent('Goodbye')
	})

	it('shows the English defaults in a language with no catalog', () => {
		renderUI(
			<LocaleProvider locale="fr-FR" catalogs={appCatalogs}>
				<AppText />
			</LocaleProvider>,
		)

		expect(greeting()).toHaveTextContent('Hello')
	})

	it('gives the catalogs to a nested provider, which adds its own', () => {
		renderUI(
			<LocaleProvider locale="es-ES" catalogs={appCatalogs}>
				<LocaleProvider catalogs={{ es: { 'test.farewell': 'Adiós' } }}>
					<AppText />
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(greeting()).toHaveTextContent('Hola')

		expect(farewell()).toHaveTextContent('Adiós')
	})

	it('lets a nested message replace the outer message with the same id', () => {
		renderUI(
			<LocaleProvider locale="es-ES" catalogs={appCatalogs}>
				<LocaleProvider catalogs={{ es: { 'test.greeting': 'Buenas' } }}>
					<AppText />
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(greeting()).toHaveTextContent('Buenas')
	})

	it('gives the catalogs to a nested provider with a locale of its own, as a request locale does', () => {
		renderUI(
			<LocaleProvider locale="en-US" catalogs={appCatalogs}>
				<LocaleProvider locale="es-ES">
					<AppText />
				</LocaleProvider>
			</LocaleProvider>,
		)

		expect(greeting()).toHaveTextContent('Hola')
	})

	it('gives one intl to the providers with the same locale and catalogs', () => {
		const intls = new Set<IntlShape>()

		function Capture() {
			intls.add(useIntl())

			return null
		}

		renderUI(
			<>
				<LocaleProvider locale="es-ES" catalogs={appCatalogs}>
					<Capture />
				</LocaleProvider>
				<LocaleProvider locale="es-ES">
					<LocaleProvider catalogs={appCatalogs}>
						<Capture />
					</LocaleProvider>
				</LocaleProvider>
			</>,
		)

		expect(intls.size).toBe(1)
	})
})

/** A loader of the catalog of the test app in one language, which the case settles by hand. */
function heldLoader(messages: Record<string, string>) {
	const load = deferred<{ default: Record<string, string> }>()

	const loader = vi.fn(() => load.promise)

	return { loader, resolve: () => load.resolve({ default: messages }) }
}

describe('LocaleProvider catalog loads', () => {
	it('loads no translation for an English locale', () => {
		const { loader } = heldLoader({ 'test.greeting': 'Hola' })

		renderUI(
			<LocaleProvider locale="en-US" catalogs={{ es: loader }}>
				<AppText />
			</LocaleProvider>,
		)

		expect(greeting()).toHaveTextContent('Hello')

		expect(loader).not.toHaveBeenCalled()
	})

	it('keeps the server markup until the translation loads, and then hydrates it', async () => {
		const messages = { 'test.greeting': 'Hola' }

		// The server markup, as a server that waits for the translation renders it.
		const html = renderToString(
			<LocaleProvider locale="es-ES" catalogs={{ es: messages }}>
				<AppText />
			</LocaleProvider>,
		)

		const container = attach(document.createElement('div'))

		container.innerHTML = html

		const { loader, resolve } = heldLoader(messages)

		const onRecoverableError = vi.fn()

		// The hydration suspends, so it goes into an `act` that the case awaits.
		await act(async () => {
			const root = hydrateRoot(
				container,
				<LocaleProvider locale="es-ES" catalogs={{ es: loader }}>
					<AppText />
				</LocaleProvider>,
				{ onRecoverableError },
			)

			onTestFinished(() => act(() => root.unmount()))
		})

		expect(loader).toHaveBeenCalledOnce()

		expect(container.innerHTML).toBe(html)

		await act(async () => resolve())

		expect(container.innerHTML).toBe(html)

		expect(onRecoverableError).not.toHaveBeenCalled()
	})

	it('shows the English defaults when the translation fails to load', async () => {
		const error = new Error('chunk not found')

		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

		const loader = vi.fn(() => Promise.reject(error))

		await act(async () => {
			renderUI(
				<LocaleProvider locale="es-ES" catalogs={{ es: loader }}>
					<AppText />
					<EmptyListbox />
				</LocaleProvider>,
			)
		})

		expect(greeting()).toHaveTextContent('Hello')

		expect(fruit()).toHaveTextContent('Select')

		expect(consoleError).toHaveBeenCalledWith(error)
	})

	it('keeps the old language until the translation of a new choice loads', async () => {
		const { loader, resolve } = heldLoader({ 'test.greeting': 'Hola' })

		const locales = ['en-US', 'es-ES'] as const

		renderUI(
			<LocaleProvider locale="en-US" locales={locales} catalogs={{ es: loader }}>
				<AppText />
				<LocaleProbe />
			</LocaleProvider>,
		)

		await act(async () => writeChoice(localeChoice(locales), 'es-ES'))

		expect(greeting()).toHaveTextContent('Hello')

		expect(screen.getByTestId('locale')).toHaveTextContent('en-US')

		await act(async () => resolve())

		expect(greeting()).toHaveTextContent('Hola')

		expect(screen.getByTestId('locale')).toHaveTextContent('es-ES')
	})
})

describe('locale cookie', () => {
	it('writes the choice to the cookie with the stored choice', () => {
		writeChoice(localeChoice(LOCALES), 'en-GB')

		expect(document.cookie).toContain('locale=en-GB')

		expect(localStorage.getItem('locale')).toBe('en-GB')

		writeChoice(localeChoice(LOCALES), 'system')

		expect(document.cookie).toContain('locale=system')
	})

	it('takes the cookie over another stored choice, as the server does', () => {
		localStorage.setItem('locale', 'en-GB')

		// biome-ignore lint/suspicious/noDocumentCookie: the test sets the cookie that a server reads.
		document.cookie = 'locale=en-AU; path=/'

		renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(screen.getByTestId('locale')).toHaveTextContent('en-AU')

		expect(document.cookie).toContain('locale=en-AU')
	})

	it('writes a choice stored before the cookie existed', () => {
		localStorage.setItem('locale', 'en-GB')

		renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(document.cookie).toContain('locale=en-GB')
	})

	it('writes no cookie for the System choice that the reader has not changed', () => {
		renderUI(
			<LocaleProvider locale="en-US" locales={LOCALES}>
				<LocaleProbe />
			</LocaleProvider>,
		)

		expect(document.cookie).not.toContain('locale=')
	})
})

describe('resolveRequestLocale', () => {
	const locales = ['en-US', 'en-GB', 'es-ES', 'es-MX'] as const

	it('takes a cookie that holds one of the locales', () => {
		expect(resolveRequestLocale({ cookie: 'es-MX', acceptLanguage: 'en-GB', locales })).toBe(
			'es-MX',
		)
	})

	it('matches the accepted languages for the System choice, in the order of their weight', () => {
		expect(
			resolveRequestLocale({
				cookie: 'system',
				acceptLanguage: 'fr-FR;q=0.9, es-ES;q=0.8, en-GB;q=0.95',
				locales,
			}),
		).toBe('en-GB')
	})

	it('reads an unknown cookie as the System choice', () => {
		expect(resolveRequestLocale({ cookie: 'de-DE', acceptLanguage: 'es', locales })).toBe('es-ES')
	})

	it('falls back to the first locale when no accepted language matches', () => {
		expect(resolveRequestLocale({ acceptLanguage: 'fr, *;q=0.1', locales })).toBe('en-US')

		expect(resolveRequestLocale({ acceptLanguage: null, locales })).toBe('en-US')
	})
})
