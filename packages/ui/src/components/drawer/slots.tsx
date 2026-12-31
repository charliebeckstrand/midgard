'use client'

import type { PanelCloseProps } from '../../primitives/panel/panel-close'
import type { PanelTriggerProps } from '../../primitives/panel/panel-trigger'
import { PanelTrigger } from '../../primitives/panel/panel-trigger'
import { createPanel } from '../../primitives/panel/slots'
import type {
	PanelBodyProps,
	PanelContentProps,
	PanelDescriptionProps,
	PanelFooterProps,
	PanelTitleProps,
} from '../../primitives/panel/types'
import { k } from '../../recipes/kata/drawer'
import type { ClosableHeaderProps } from '../button/button-close'
import { createPanelClose, createPanelHeader } from '../button/button-close'

/** Props for {@link DrawerTitle}: the heading `level` (default 2) plus the heading attributes. */
export type DrawerTitleProps = PanelTitleProps
/** Props for {@link DrawerDescription} (`<p>` attributes). */
export type DrawerDescriptionProps = PanelDescriptionProps
/** Props for {@link DrawerHeader}: `closable` plus the `<div>` attributes. */
export type DrawerHeaderProps = ClosableHeaderProps
/** Props for {@link DrawerBody} (`<div>` attributes). */
export type DrawerBodyProps = PanelBodyProps
/** Props for {@link DrawerFooter} (`<div>` attributes). */
export type DrawerFooterProps = PanelFooterProps
/** Props for {@link DrawerContent} (`<div>` attributes). */
export type DrawerContentProps = PanelContentProps

const { Title, Description, Header, Body, Footer, Content, DefaultFooter } = createPanel(
	'drawer',
	k(),
)

/** Props for {@link DrawerClose}: one clickable child, or none for the standard Close button. */
export type DrawerCloseProps = Partial<PanelCloseProps>

/**
 * The close control of the enclosing {@link Drawer}. With no child, it renders
 * the standard Close button, which is also the default footer of the drawer.
 * The standard button stays live in a locked scope, such as a submitting form.
 * With one child, a click on the child closes the drawer, and the child's own
 * `onClick` runs first.
 */
const Close = createPanelClose('drawer')

/**
 * `<div>` header of the drawer: the title and the description, or a row such as
 * the title with a close button. It stands the panel inset from the top edge, as
 * the heading of a dialog does, at each density. A title or a description in it
 * takes no inset of its own. A header with a `<Breadcrumb>` has equal space above
 * and below its row, unless the drawer has a handle. A `closable` header puts an X
 * close at the end of the line of the title.
 */
const ClosableHeader = createPanelHeader('drawer', Header)

/**
 * `<div>` scroll region for the drawer's main content; fills remaining height and scrolls on overflow.
 * While it scrolls, it is a tab stop, so a keyboard user can scroll it (WCAG 2.1.1).
 * Its side inset is a margin, and a small padding holds the focus rings of its
 * content. Give `mx-0 px-0` for content as wide as the panel.
 */
export const DrawerBody = Body

/**
 * `<div>` wrapper that fills the remaining height of the drawer. It can hold the body
 * and the footer, for example in a form, and the footer stays at the foot of the panel.
 */
export const DrawerContent = Content

/**
 * The footer that {@link Drawer} renders after its children while no `DrawerFooter` is
 * mounted. Its child is the content of the row.
 *
 * @internal
 */
export const DrawerDefaultFooter = DefaultFooter

/** `<p>` supporting copy; registers as the drawer's `aria-describedby` target. */
export const DrawerDescription = Description

/**
 * `<div>` action row pinned to the drawer's foot. It replaces the default footer of
 * the drawer, which holds the standard Close button.
 */
export const DrawerFooter = Footer

/**
 * Opens the panel of the enclosing {@link Drawer}. A single element child is cloned, and a
 * click on it opens the panel. The trigger stamps `aria-haspopup="dialog"`, `aria-expanded`,
 * and, while the panel is open, `aria-controls`. It stamps `data-open` while the panel is
 * open, and `data-disabled` while it is disabled. It must be inside the `<Drawer>` root.
 * Aliases the shared `PanelTrigger` primitive.
 */
export const DrawerTrigger = PanelTrigger

/** `h{level}` heading, `<h2>` by default; registers as the drawer's `aria-labelledby` target with density-scaled type. */
export const DrawerTitle = Title

export {
	ClosableHeader as DrawerHeader,
	Close as DrawerClose,
	type PanelTriggerProps as DrawerTriggerProps,
}
