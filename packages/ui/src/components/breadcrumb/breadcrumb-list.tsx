import type { ComponentProps } from 'react'
import { k } from '../../recipes/kata/breadcrumb'
import { createSlot } from '../../utilities/create-slot'

/** Props for {@link BreadcrumbList}; the underlying `<ol>` attributes. */
export type BreadcrumbListProps = ComponentProps<'ol'>

/**
 * Ordered list (`<ol>`) holding the crumbs and separators of a `<Breadcrumb>`.
 * Static leaf: renders in React Server Components.
 */
export const BreadcrumbList = createSlot('ol', 'breadcrumb-list', k().list)
