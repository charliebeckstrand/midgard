'use client'

import type { ComponentProps, ComponentType } from 'react'
import { createContext } from '../../core/create-context'

/** Props passed to the registered link component: a required `href` plus the standard anchor attributes. */
export type LinkProps = {
	/** The URL of the link. */
	href: string
} & Omit<ComponentProps<'a'>, 'href'>

/** The framework link component an app registers, or the `'a'` fallback. */
export type LinkComponent = ComponentType<LinkProps> | 'a'

/**
 * Value carried by `LinkContext`: the registered link component.
 *
 * @internal
 */
export type LinkContextValue = {
	component: LinkComponent
}

const link = createContext<LinkContextValue>('Link', { default: { component: 'a' } })

/**
 * Link context: exposes the framework-specific link component an app
 * registers (e.g. `next/link`). The user-facing `<Link>` lives in
 * `components/link`; `<UIProvider>` (which registers it) lives in
 * `providers/ui`. Primitives consume the context to render links without
 * depending on either. Defaults to the plain `'a'` element outside any
 * provider. An app registers its link with the `link` prop of `UIProvider`.
 *
 * @internal
 */
export const LinkContext = link[0]

/**
 * Reads the framework link component that an app registers through
 * {@link LinkContext}, or the plain `'a'` element outside any provider.
 */
export const useLink = link[1]
