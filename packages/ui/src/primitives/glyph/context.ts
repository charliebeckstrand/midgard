'use client'

import { createContext } from '../../core/create-context'
import type { GlyphIcons } from './types'

/**
 * The icons that an app registers through `<UIProvider icons>`. Each `Glyph`
 * reads it. Defaults to no icons outside any provider, so each glyph draws its
 * Lucide default.
 *
 * @internal
 */
export const [GlyphIconsContext] = createContext<GlyphIcons>('GlyphIcons', { default: {} })
