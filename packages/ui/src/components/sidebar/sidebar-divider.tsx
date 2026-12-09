import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/sidebar'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link SidebarDivider} (`<hr>` attributes). */
export type SidebarDividerProps = ComponentProps<'hr'>

/**
 * Horizontal rule separating groups of items within a `Sidebar`.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const SidebarDivider = createSlot('hr', 'sidebar-divider', k().divider)
