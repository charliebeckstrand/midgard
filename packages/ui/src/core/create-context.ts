'use client'

import type { Context as ReactContext } from 'react'
import { createContext as reactCreateContext, use } from 'react'

const MISSING = Symbol('createContext.missing')

type Options<T> = { default: T } | { error: string } | { within: string }

/**
 * Creates a typed context and its consumer hook. The Context itself is the
 * Provider; render `<MyContext value={…}>` directly (React 19).
 *
 * - Without options, the hook throws `use${name} must be used within <${name}>`
 *   when used outside a provider. That is for required context, such as Menu,
 *   Tabs, or Dialog.
 * - With `{ default }`, the hook returns the default when used outside a
 *   provider; for optional / ambient context (Glass, Skeleton, Headless,
 *   Density, Control, etc.).
 * - With `{ within }`, the hook still throws when used outside a provider, and
 *   the message names that wrapper in place of the context. That is for a unit
 *   that splits its state into several contexts with names of their own, such
 *   as `MenuState` and `MenuPointer`: the developer must add `<Menu>`.
 * - With `{ error }`, the hook still throws when used outside a provider, with
 *   the supplied message instead of the default template. That covers the case
 *   where the consumer name (e.g. `PanelClose`) differs from the wrapper the
 *   developer needs to add (`Dialog` / `Sheet` / `Drawer`).
 *
 * For thin cases where a named hook would be empty sugar, discard the hook
 * and let consumers `use(Context)` directly.
 *
 * An editor shows no doccomment for a name that a statement destructures from
 * an array. Thus a public context or hook does not come from a destructure.
 * Keep the tuple in a `const`, and give each public name its own declaration
 * with its doccomment (CONVENTIONS.md §12.1).
 *
 * @example
 *   // Required:
 *   export const [TabsContext, useTabs] = createContext<TabsContextValue>('Tabs')
 *
 *   // Optional with a value default, with a public hook:
 *   const glass = createContext<boolean>('Glass', { default: false })
 *
 *   export const GlassContext = glass[0]
 *
 *   /** Tells whether the glass applies here: true inside a `<GlassProvider>`. *\/
 *   export const useGlass = glass[1]
 *
 *   // Required with a custom error:
 *   export const [PanelStateContext, usePanelState] =
 *     createContext<PanelStateContextValue>('PanelState', {
 *       error: 'A panel part must be rendered inside a Dialog, Sheet, or Drawer',
 *     })
 *
 *   // Thin: skip the hook, consumers use(Context) directly:
 *   const [OffcanvasContext] =
 *     createContext<OffcanvasContextValue | null>('Offcanvas', { default: null })
 */
export function createContext<T>(name: string, options?: Options<T>): [ReactContext<T>, () => T] {
	// The symbol is private to this module, so only a missing provider gives it.
	const Context = reactCreateContext<T>(
		options && 'default' in options ? options.default : (MISSING as never),
	)

	// React DevTools shows the context as `<${name}>`.
	Context.displayName = name

	// The component that provides the context, which a missing-provider error names.
	const wrapper = options && 'within' in options ? options.within : name

	function useContextValue(): T {
		const value = use(Context)

		if (value === MISSING) {
			throw new Error(
				options && 'error' in options
					? options.error
					: `use${name} must be used within <${wrapper}>`,
			)
		}

		return value
	}

	return [Context, useContextValue]
}
