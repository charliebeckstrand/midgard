import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/menu'
import { createSlot } from '../../utilities/create-slot'
import type { KbdProps } from '../kbd'
import { Kbd } from '../kbd'

/** The slots of a row of the menu. */
const row = k.item()

/** The slots of a menu panel. */
const panel = k()

/** Props for {@link MenuSection}: native `<fieldset>` attributes. */
export type MenuSectionProps = ComponentProps<'fieldset'>

/**
 * A group of related menu items under a {@link MenuHeading}; renders a `<fieldset>`.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const MenuSection = createSlot('fieldset', 'menu-section', panel.section)

/** Props for {@link MenuHeading}: native `<legend>` attributes. */
export type MenuHeadingProps = ComponentProps<'legend'>

/**
 * The name of a {@link MenuSection}; renders a `<legend>`. Put it as the first child of a
 * `MenuSection` only. HTML allows a `<legend>` only as the first child of a
 * `<fieldset>`, so a `MenuHeading` in another place is invalid and names nothing.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const MenuHeading = createSlot('legend', 'menu-heading', panel.heading)

/** Props for {@link MenuSeparator}: native `<hr>` attributes. */
export type MenuSeparatorProps = ComponentProps<'hr'>

/**
 * Visual divider between menu groups; renders an `<hr>`. The rule starts and ends
 * where the content of the rows starts and ends. On each side of it is the space
 * between two rows.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const MenuSeparator = createSlot('hr', 'menu-separator', panel.separator)

/** Props for {@link MenuLabel}: native `<span>` attributes. */
export type MenuLabelProps = ComponentProps<'span'>

/**
 * Primary text of a {@link MenuItem}; renders a `<span>`.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const MenuLabel = createSlot('span', 'menu-label', row.label)

/** Props for {@link MenuText}: native `<span>` attributes. */
export type MenuTextProps = ComponentProps<'span'>

/**
 * A wrapper that stacks a {@link MenuLabel} over a {@link MenuDescription} in a
 * {@link MenuItem}; renders a `<span>`. Without it, the description sits beside
 * the label. It takes the free width of the row, so a leading icon stays beside
 * the text.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * @example
 * ```tsx
 * <MenuItem>
 *   <MenuText>
 *     <MenuLabel>Orders</MenuLabel>
 *     <MenuDescription>Every sale, ten rows to a page</MenuDescription>
 *   </MenuText>
 * </MenuItem>
 * ```
 */
export const MenuText = createSlot('span', 'menu-text', row.text)

/** Props for {@link MenuDescription}: native `<span>` attributes. */
export type MenuDescriptionProps = ComponentProps<'span'>

/**
 * Secondary descriptive text within a {@link MenuItem}; renders a `<span>`.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export const MenuDescription = createSlot('span', 'menu-description', row.description)

/** Props for {@link MenuShortcut}: identical to {@link KbdProps}. */
export type MenuShortcutProps = KbdProps

/**
 * Trailing keyboard-shortcut hint for a {@link MenuItem}; styled {@link Kbd}.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function MenuShortcut({ className, ...props }: MenuShortcutProps) {
	return <Kbd data-slot="menu-shortcut" className={cn(row.shortcut, className)} {...props} />
}
