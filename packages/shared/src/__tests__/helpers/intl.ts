import type { ReactNode } from 'react'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import type { IntlShape } from 'ui/primitives/intl'
import { useIntl } from 'ui/primitives/intl'
import type { LocaleProviderProps } from 'ui/providers/locale'
import { LocaleProvider } from 'ui/providers/locale'
import { catalogs } from '../../locale/catalogs'

/** The English server markup of `node`, with the catalogs of shared, as `AppProviders` gives them. */
export function renderInEnglish(node: ReactNode): string {
	// The third argument gives the children, which the props type requires.
	const props = { locale: 'en', catalogs } as LocaleProviderProps

	return renderToString(createElement(LocaleProvider, props, node))
}

/**
 * The intl that a component under `AppProviders` reads in English, with the
 * catalogs of shared. A pure builder that takes an intl, such as a field
 * validator, takes this one in a test.
 */
export function englishIntl(): IntlShape {
	let intl: IntlShape | undefined

	function Probe() {
		intl = useIntl()

		return null
	}

	renderInEnglish(createElement(Probe))

	if (!intl) throw new Error('The probe read no intl.')

	return intl
}
