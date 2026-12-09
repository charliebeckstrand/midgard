import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/sidebar'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link SidebarSection} (`<div>` attributes). */
export type SidebarSectionProps = ComponentProps<'div'>

/**
 * A block that groups related sidebar content (a heading, a `SidebarList`, a divider).
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const SidebarSection = createSlot('div', 'sidebar-section', k().section)
