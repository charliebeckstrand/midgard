'use client'

import { use, useSyncExternalStore } from 'react'
import { createContext } from '../../core/create-context'
import type { ReadableStore } from '../../utilities/emitter'
import { createFixedStore } from '../../utilities/emitter'

const glass = createContext<boolean>('Glass', { default: false })

/**
 * The ambient glass flag. A `<GlassProvider>` sets it. {@link useGlass} reads it.
 *
 * @internal
 */
export const GlassContext = glass[0]

/**
 * Tells whether the glass applies here: true inside a `<GlassProvider>`. Form fields
 * switch to the glass variant when no explicit variant is set. Popover, Menu,
 * and Tooltip read the flag themselves through {@link useResolvedGlass}, and
 * their `glass` prop overrides it. Dialog, Drawer, and Sheet do not read the
 * flag: they follow the Surfaces setting of the reader
 * ({@link useReaderGlass}). The phone sheet of a Menu and the phone dialogs of
 * a DatePicker and a ColorPicker are the exception: each takes the glass of
 * the popover that it replaces. Button does not read the flag.
 * Read at the leaf; does not compose into size resolution.
 */
export const useGlass = glass[1]

/**
 * The store of whether the Surfaces setting of the reader is `'glass'`.
 * `AppearanceProvider` gives it. With no provider, the surfaces are solid. The
 * context carries the store, not the value, so a change of the setting renders
 * only its readers.
 *
 * @internal
 */
export const [GlassSurfacesContext] = createContext<ReadableStore<boolean>>('GlassSurfaces', {
	default: createFixedStore(false),
})

/**
 * Whether the Surfaces setting of the reader is `'glass'`. The server render
 * and the hydration render read `false`, the value of the default setting,
 * and the stored setting applies in the render after hydration.
 */
function useGlassSurfaces(): boolean {
	const store = use(GlassSurfacesContext)

	return useSyncExternalStore(store.subscribe, store.get, () => false)
}

const popoverGlass = createContext<boolean>('PopoverGlass', { default: false })

/**
 * The glass of the popover that a panel replaces. On a phone, a Menu opens a
 * Drawer, and a DatePicker and a ColorPicker open a Dialog, in place of the
 * popover. Each writes the resolved glass of the popover here. Then the
 * panel has the surface that the popover has on a desktop. A panel clears the flag for its contents, so a panel that
 * opens inside it follows its own rule.
 *
 * @internal
 */
export const PopoverGlassContext = popoverGlass[0]

const usePopoverGlass = popoverGlass[1]

/**
 * Resolve the recipe `surface` variant for the panel of a Dialog, a Drawer, or
 * a Sheet. It follows the Surfaces setting of the reader: `'glass'` gives
 * `'glass'`, and `'solid'` gives `undefined`. A `<GlassProvider>` does not
 * change it. A panel that replaces a glass popover is also glass
 * ({@link PopoverGlassContext}).
 *
 * @returns `'glass'`, or `undefined` for the recipe's default variant.
 * @internal
 */
export function useReaderGlass(): 'glass' | undefined {
	const reader = useGlassSurfaces()

	const popover = usePopoverGlass()

	return reader || popover ? 'glass' : undefined
}

/**
 * Resolve the recipe `surface` variant for a Popover, a Menu, or a Tooltip. A
 * set `glass` prop wins: `true` gives `'glass'`, and `false` gives `undefined`
 * also inside a `<GlassProvider>`. With no `glass` prop, the result follows the
 * ambient flag. `undefined` keeps the recipe's default variant. The Surfaces
 * setting of the reader does not change it.
 *
 * @param glass - The `glass` shorthand prop on the consuming component. Omit it to follow the ambient flag.
 * @returns `'glass'`, or `undefined`.
 * @see {@link useGlass}
 */
export function useResolvedGlass(glass: boolean | undefined): 'glass' | undefined {
	const ambient = useGlass()

	return (glass ?? ambient) ? 'glass' : undefined
}
