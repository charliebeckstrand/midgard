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
import { k } from '../../recipes/kata/dialog'
import type { ClosableHeaderProps } from '../button/button-close'
import { createPanelClose, createPanelHeader } from '../button/button-close'

const { Title, Description, Header, Body, Footer, Content, DefaultFooter } = createPanel(
	'dialog',
	k(),
)

/** Props for {@link DialogTitle}: the heading `level` (default 2) plus the heading attributes. */
export type DialogTitleProps = PanelTitleProps
/** Props for {@link DialogDescription} (`<p>` attributes). */
export type DialogDescriptionProps = PanelDescriptionProps
/** Props for {@link DialogHeader}: `closable` plus the `<div>` attributes. */
export type DialogHeaderProps = ClosableHeaderProps
/** Props for {@link DialogBody} (`<div>` attributes). */
export type DialogBodyProps = PanelBodyProps
/** Props for {@link DialogFooter} (`<div>` attributes). */
export type DialogFooterProps = PanelFooterProps
/** Props for {@link DialogContent} (`<div>` attributes). */
export type DialogContentProps = PanelContentProps

/** Props for {@link DialogClose}: one clickable child, or none for the standard Close button. */
export type DialogCloseProps = Partial<PanelCloseProps>

/**
 * The close control of the enclosing {@link Dialog}. With no child, it renders
 * the standard Close button, which is also the default footer of the dialog.
 * The standard button stays live in a locked scope, such as a submitting form.
 * With one child, a click on the child closes the dialog, and the child's own
 * `onClick` runs first.
 */
const Close = createPanelClose('dialog')

/**
 * `<div>` grouping the dialog's title and description. A header with a
 * `<Breadcrumb>` has equal space above and below its row. A `closable` header
 * puts an X close at the end of the line of the title.
 */
const ClosableHeader = createPanelHeader('dialog', Header)

/**
 * `<div>` scroll region for the dialog's main content; marked as a scroll region for overflow handling.
 * While it scrolls, it is a tab stop, so a keyboard user can scroll it (WCAG 2.1.1).
 */
export const DialogBody = Body

/** `<div>` wrapper for arbitrary dialog content outside the header/body/footer rhythm. */
export const DialogContent = Content

/**
 * The footer that {@link Dialog} renders after its children while no `DialogFooter` is
 * mounted. Its child is the content of the row.
 *
 * @internal
 */
export const DialogDefaultFooter = DefaultFooter

/** `<p>` supporting copy; registers as the dialog's `aria-describedby` target. */
export const DialogDescription = Description

/**
 * `<div>` action row pinned to the dialog's foot. It replaces the default footer of
 * the dialog, which holds the standard Close button.
 */
export const DialogFooter = Footer

/**
 * Opens the panel of the enclosing {@link Dialog}. A single element child is cloned, and a
 * click on it opens the panel. The trigger stamps `aria-haspopup="dialog"`, `aria-expanded`,
 * and, while the panel is open, `aria-controls`. It stamps `data-open` while the panel is
 * open, and `data-disabled` while it is disabled. It must be inside the `<Dialog>` root.
 * Aliases the shared `PanelTrigger` primitive.
 */
export const DialogTrigger = PanelTrigger

/** `h{level}` heading, `<h2>` by default; registers as the dialog's `aria-labelledby` target with density-scaled type. */
export const DialogTitle = Title

export {
	ClosableHeader as DialogHeader,
	Close as DialogClose,
	type PanelTriggerProps as DialogTriggerProps,
}
