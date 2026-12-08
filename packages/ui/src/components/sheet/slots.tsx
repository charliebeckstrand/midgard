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
import { k } from '../../recipes/kata/sheet'
import type { ClosableHeaderProps } from '../button/button-close'
import { createPanelClose, createPanelHeader } from '../button/button-close'

/** Props for {@link SheetTitle}: the heading `level` (default 2) plus the heading attributes. */
export type SheetTitleProps = PanelTitleProps
/** Props for {@link SheetDescription} (`<p>` attributes). */
export type SheetDescriptionProps = PanelDescriptionProps
/** Props for {@link SheetHeader}: `closable` plus the `<div>` attributes. */
export type SheetHeaderProps = ClosableHeaderProps
/** Props for {@link SheetBody} (`<div>` attributes). */
export type SheetBodyProps = PanelBodyProps
/** Props for {@link SheetFooter} (`<div>` attributes). */
export type SheetFooterProps = PanelFooterProps
/** Props for {@link SheetContent} (`<div>` attributes). */
export type SheetContentProps = PanelContentProps

/**
 * Sheet content slots, exported as `SheetTitle`, `SheetDescription`,
 * `SheetHeader`, `SheetBody`, `SheetFooter`, and `SheetContent`. `Title`/`Description` register
 * with the panel's a11y context to supply the dialog's accessible name and
 * description; `Header`/`Body`/`Footer` lay out the panel's regions.
 */
const { Title, Description, Header, Body, Footer, Content, DefaultFooter } = createPanel(
	'sheet',
	k(),
)

/** Props for {@link SheetClose}: one clickable child, or none for the standard Close button. */
export type SheetCloseProps = Partial<PanelCloseProps>

/**
 * A control that closes the enclosing {@link Sheet}. With no child, it renders
 * the standard Close button, which is also the default footer of the sheet.
 * The standard button stays live in a locked scope, such as a submitting form.
 * With one child, a click on the child closes the sheet, and the child's own
 * `onClick` runs first.
 */
const Close = createPanelClose('sheet')

/**
 * The header of a sheet: a `<div>` that holds the title and the description, or a
 * row such as the title with a close button. It stands the panel inset from the
 * top edge, as the heading of a dialog does, at each density. A title or a
 * description in it takes no inset of its own. A `closable` header puts an X
 * close at the end of the line of the title.
 */
const ClosableHeader = createPanelHeader('sheet', Header)

/**
 * The body of a sheet, which scrolls when its content is tall. It is a `<div>`
 * that fills the remaining height. While it scrolls, it is a tab stop, so a
 * keyboard user can scroll it (WCAG 2.1.1). Its side inset is a margin, so the focus
 * ring of the body shows inside the panel. Give `mx-0`, not `px-0`, for a body
 * as wide as the panel.
 */
export const SheetBody = Body

/**
 * `<div>` wrapper that fills the remaining height of the sheet. It can hold the body
 * and the footer, for example in a form, and the footer stays at the foot of the panel.
 */
export const SheetContent = Content

/**
 * The footer that {@link Sheet} renders after its children while no `SheetFooter` is
 * mounted. Its child is the content of the row.
 *
 * @internal
 */
export const SheetDefaultFooter = DefaultFooter

/** The description of a sheet: a `<p>` that registers as the sheet's `aria-describedby` target. */
export const SheetDescription = Description

/**
 * The footer of a sheet: a `<div>` action row pinned to the sheet's foot. It replaces the
 * default footer of the sheet, which holds the standard Close button.
 */
export const SheetFooter = Footer

/**
 * A trigger that opens the panel of the enclosing {@link Sheet}. A single
 * element child is cloned, and a click on it opens the panel. The trigger
 * stamps `aria-haspopup="dialog"`, `aria-expanded`, and, while the panel is
 * open, `aria-controls`. It stamps `data-open` while the panel is open, and
 * `data-disabled` while it is disabled. It must be inside the `<Sheet>` root.
 * Aliases the shared `PanelTrigger` primitive.
 */
export const SheetTrigger = PanelTrigger

/**
 * The title of a sheet: an `h{level}` heading, `<h2>` by default, that registers as the
 * sheet's `aria-labelledby` target. Its type scales with density.
 */
export const SheetTitle = Title

export {
	ClosableHeader as SheetHeader,
	Close as SheetClose,
	type PanelTriggerProps as SheetTriggerProps,
}
