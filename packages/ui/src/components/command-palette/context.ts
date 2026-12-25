'use client'

import { createContext } from '../../core/create-context'
import type { KeyedStore } from '../../utilities/keyed-store'

/**
 * Whether the preview of each option shows, by the id of the option.
 * `undefined` outside a palette.
 *
 * @internal
 */
export const [CommandPalettePreviewContext] = createContext<
	KeyedStore<string, boolean> | undefined
>('CommandPalettePreview', { default: undefined })
