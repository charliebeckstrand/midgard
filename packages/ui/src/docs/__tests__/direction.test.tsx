import { fireEvent, render, screen } from '@testing-library/react'
import { LocaleProvider } from 'ui/providers/locale'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { DirectionListbox, useDocsDirection } from '../app/direction.tsx'
import { LOCALES } from '../app/language.ts'

// The direction setting of the docs gives its choice to the root
// `LocaleProvider` as its `dir`. "System" gives no `dir`, so the page has the
// direction of its language. The choice is not stored, so a reload starts at
// "System".

/** The text info of an `Intl.Locale`, as far as the cases read it. */
type TextInfo = { direction: 'ltr' | 'rtl' }

/**
 * Sets the choice back to "System" after the case, as the choice is a state of
 * the module, which the cases of the file share.
 */
function resetAfterCase(): void {
	onTestFinished(() => {
		const { container, unmount } = render(<DirectionListbox />)

		pick('System')

		unmount()

		container.remove()
	})
}

/**
 * The shell of `root.tsx` in small: a `LocaleProvider` with a locale, which
 * takes the choice as its `dir`, and the picker and a probe in it.
 */
function Shell() {
	return (
		<LocaleProvider locale="en" locales={['en', 'de']} dir={useDocsDirection()}>
			<DirectionListbox />
			<p>Probe</p>
		</LocaleProvider>
	)
}

/** Opens the picker and clicks the option with the given name. */
function pick(option: string): void {
	fireEvent.click(screen.getByRole('combobox', { name: 'Direction' }))

	fireEvent.click(screen.getByRole('option', { name: option }))
}

/** The text of the picker. */
function shown(): string {
	return screen.getByRole('combobox', { name: 'Direction' }).textContent ?? ''
}

/** The direction that the probe lays out in: the `dir` of its nearest element with one. */
function probeDirection(): string | null | undefined {
	return screen.getByText('Probe').closest('[dir]')?.getAttribute('dir')
}

describe('the direction setting of the docs', () => {
	beforeEach(resetAfterCase)

	it('lays out the shell in the chosen direction, and "System" gives the direction of the language', () => {
		render(<Shell />)

		expect(shown()).toContain('System')

		expect(probeDirection()).toBe('ltr')

		pick('Right to left')

		expect(probeDirection()).toBe('rtl')

		pick('Left to right')

		expect(probeDirection()).toBe('ltr')

		pick('System')

		expect(probeDirection()).toBe('ltr')
	})

	it('stores no choice, so a reload starts at "System"', () => {
		const setItem = vi.spyOn(Storage.prototype, 'setItem')

		render(<Shell />)

		pick('Right to left')

		expect(setItem).not.toHaveBeenCalled()
	})

	it('shows the choice again when the settings open again', () => {
		const { unmount } = render(<DirectionListbox />)

		pick('Right to left')

		unmount()

		render(<DirectionListbox />)

		expect(shown()).toContain('Right to left')
	})

	// "System" sets no `dir`, so it is left to right only while each language of
	// the docs is left to right. A right-to-left language needs a direction
	// from its locale.
	it.each(LOCALES)('has a left-to-right language for each locale (%s)', (locale) => {
		// The text info of a locale gives its direction. Node 22 has only the
		// `textInfo` accessor. Node 24 has the accessor and the `getTextInfo()`
		// method. Node 26 (V8 14.6) has only the method. The test reads the form
		// that the runtime has, so the result does not change with the version of
		// Node. Neither form is in the ES2023 types of the `lib` of the tsconfig.
		const intlLocale = new Intl.Locale(locale) as Intl.Locale & {
			getTextInfo?: () => TextInfo
			textInfo?: TextInfo
		}

		const textInfo = intlLocale.getTextInfo?.() ?? intlLocale.textInfo

		expect(textInfo?.direction).toBe('ltr')
	})
})
