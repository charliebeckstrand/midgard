'use client'

import { createContext } from '../../core/create-context'

const contentHeight = createContext<boolean>('ContentHeight', { default: false })

/**
 * Whether the enclosing box can take the height of its content, such as a
 * dashboard tile that its `mount` does not hold back. The box provides `true`,
 * and a widget claims the height with `useContentHeightClaim`.
 */
export const ContentHeightContext = contentHeight[0]

/**
 * Whether the reader is in a box that can take the height of its content.
 *
 * @internal `useContentHeightClaim` is the one reader.
 */
export const useContentHeightBox = contentHeight[1]
