'use client'

import { createContext } from '../../core/create-context'

const landmark = createContext<'main' | null>('Landmark', { default: null })

/**
 * The landmark of the page that holds an element: `'main'` inside a main
 * {@link Landmark}, and `null` outside one.
 *
 * @internal
 */
export const LandmarkContext = landmark[0]

/**
 * Tells which landmark of the page holds the caller.
 *
 * @remarks
 * A layout inside the main landmark of another layout is content of that
 * landmark. A landmark that such a layout owns for the page does not apply
 * there. {@link Landmark} reads this hook for the landmarks that it renders. A
 * layout of ui, such as `Sidebar`, reads it for a landmark of its own.
 *
 * @returns `'main'` inside a main `Landmark`, and `null` outside one.
 *
 * @internal
 */
export const useLandmark = landmark[1]
