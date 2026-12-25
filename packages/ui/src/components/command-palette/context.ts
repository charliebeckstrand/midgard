'use client'

import { createContext } from '../../core/create-context'
import type { KeyedStore } from '../../utilities/keyed-store'

type CommandPalettePreviewContextValue = {
	/** Whether each option has the highlight, by its id. */
	activeStore: KeyedStore<string, boolean>
	/** The preview pane, or `null` before it mounts. */
	pane: HTMLElement | null
}

/**
 * Gives an item the pane that its `preview` renders in, and the highlight that
 * decides when. `undefined` outside a palette.
 *
 * @internal
 */
export const [CommandPalettePreviewContext] = createContext<
	CommandPalettePreviewContextValue | undefined
>('CommandPalettePreview', { default: undefined })
