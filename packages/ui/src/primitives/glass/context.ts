'use client'

import { createContext } from '../../core/create-context'

/**
 * Ambient flag: true inside `<GlassProvider>`. Read it through
 * {@link useGlass}.
 */
export const [GlassContext, useAmbientGlass] = createContext<boolean>('Glass', { default: false })

/**
 * True while the Surfaces setting of the reader is `'glass'`.
 * `AppearanceProvider` writes it. With no provider, the surfaces are solid.
 */
export const [GlassSurfacesContext, useGlassSurfaces] = createContext<boolean>('GlassSurfaces', {
	default: false,
})

/**
 * The glass of the overlay that a panel stands in for. On a phone, a Menu or a
 * DatePicker opens a Drawer in place of its popover, and writes the resolved
 * glass of the popover here. Then the Drawer has the surface that the popover
 * has on a desktop. A panel clears the flag for its contents, so a panel that
 * opens inside it follows its own rule.
 *
 * @internal
 */
export const [StandInGlassContext, useStandInGlass] = createContext<boolean>('StandInGlass', {
	default: false,
})

/**
 * Whether the glass applies here: true inside a `<GlassProvider>`. Form fields
 * switch to the glass variant when no explicit variant is set. Popover, Menu,
 * and Tooltip read the flag themselves through {@link useResolvedSurface}, and
 * their `glass` prop overrides it. Dialog, Drawer, and Sheet do not read the
 * flag: they follow the Surfaces setting of the reader
 * ({@link useReaderSurface}). The phone sheet of a Menu or a DatePicker is the
 * exception: it takes the glass of the popover that it replaces. Button does
 * not read the flag.
 * Read at the leaf; does not compose into size resolution.
 */
export function useGlass(): boolean {
	return useAmbientGlass()
}

/**
 * Resolve the recipe `surface` variant for the panel of a Dialog, a Drawer, or
 * a Sheet. It follows the Surfaces setting of the reader: `'glass'` gives
 * `'glass'`, and `'solid'` gives `undefined`. A `<GlassProvider>` does not
 * change it. A panel that stands in for a glass popover is also glass
 * ({@link StandInGlassContext}).
 *
 * @returns `'glass'`, or `undefined` for the recipe's default variant.
 */
export function useReaderSurface(): 'glass' | undefined {
	const reader = useGlassSurfaces()

	const standIn = useStandInGlass()

	return reader || standIn ? 'glass' : undefined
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
export function useResolvedSurface(glass: boolean | undefined): 'glass' | undefined {
	const ambient = useAmbientGlass()

	return (glass ?? ambient) ? 'glass' : undefined
}
