'use client'

import { createContext } from '../../core/create-context'
import type { CatalogChain } from './intl-catalog'
import { intlEn, uiChain } from './intl-catalog'
import type { IntlShape } from './types'

const intl = createContext<IntlShape>('Intl', { default: intlEn })

/**
 * The context of the intl that `IntlProvider` gives. Outside each provider, it
 * holds an English intl, so a component renders its default messages with no
 * provider. A control reads it through {@link useIntl}.
 *
 * @internal
 */
export const IntlContext = intl[0]

/**
 * Reads the intl of the nearest `LocaleProvider`: the formatter of its locale,
 * with the messages of its language. The messages are the catalogs of ui, with
 * the `catalogs` of each enclosing `LocaleProvider` merged over them. Outside
 * each provider, it gives an English intl, so a component renders its default
 * messages with no provider.
 *
 * ```tsx
 * const intl = useIntl()
 *
 * return <Button>{intl.formatMessage(messages.signIn)}</Button>
 * ```
 *
 * @returns The FormatJS intl of the nearest provider.
 */
export const useIntl = intl[1]

/**
 * The context of the catalogs of the nearest `IntlProvider`: the catalogs of ui,
 * then each `catalogs` of the enclosing providers. A nested provider adds its
 * own `catalogs` after these. Outside each provider, it holds the catalogs of
 * ui.
 *
 * @internal
 */
export const [IntlCatalogsContext, useIntlCatalogs] = createContext<CatalogChain>('IntlCatalogs', {
	default: uiChain,
})
