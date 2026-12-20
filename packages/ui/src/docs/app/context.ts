import type { NavigateFunction } from 'react-router'
import { createContext } from 'ui/core'

/**
 * The `navigate` of the shell. The function of the root route does not change,
 * so a link that reads it does not render again on a navigation.
 */
export const [NavigateContext, useShellNavigate] = createContext<NavigateFunction>('Navigate')

/**
 * The function of the shell that opens a page (`usePageOpen`). It does not
 * change on a navigation, so a link that reads it does not render again. Outside
 * the shell, an open goes to the page at once.
 */
export const [PageOpenContext, useShellOpen] = createContext<
	(page: string, go: () => void) => void
>('PageOpen', { default: (_page, go) => go() })
