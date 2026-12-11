import type { ReactNode } from 'react'
import { GlassScope } from './glass-scope'

/** Props for {@link GlassProvider}. */
export type GlassProviderProps = {
	children: ReactNode
}

/**
 * A provider that turns on the glass look for the components inside it. The
 * flag switches each glass-aware descendant to its glass variant. Form fields
 * adopt the glass variant when no explicit variant is set. Popover, Menu, and
 * Tooltip read the flag themselves through `useResolvedGlass`. On a phone,
 * the bottom sheet of a Menu and the dialog of a DatePicker take the glass of
 * the popover that they replace. Dialog, Drawer, and Sheet do not read the flag: they follow
 * the Surfaces setting of the reader. Button does not read the flag. Renders a `display: contents` span.
 *
 * A glass surface has no fill. Under forced colors, or when the reader asks for
 * less transparency (`prefers-reduced-transparency`), it paints an opaque fill.
 * Muted prose on a glass surface, such as a description, takes the default
 * ink, because the content behind the glass is the ground of its text. A muted
 * state, such as an unselected tab, keeps its ink.
 *
 * @remarks The file has no `'use client'`, so an RSC tree can host the
 * provider. A client leaf writes the context.
 *
 * @see {@link useGlass} for reading the flag at a leaf.
 */
export function GlassProvider({ children }: GlassProviderProps) {
	return (
		<GlassScope>
			<span data-slot="glass" className="contents">
				{children}
			</span>
		</GlassScope>
	)
}
