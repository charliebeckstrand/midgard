import type { ComponentProps, RefObject } from 'react'
import type { HeadingLevel } from '../../recipes/kata/heading'

/** Props for a panel `Title` slot (`<h2>` by default): the heading `level` plus the native heading attributes. @internal */
export type PanelTitleProps = ComponentProps<'h2'> & {
	/**
	 * Heading level of the rendered title. Level 2 fits a modal panel, which is
	 * the top of its own outline. Set it for a non-modal panel, which is a part of
	 * the outline of the page. The font weight follows the level.
	 * @defaultValue 2
	 */
	level?: HeadingLevel
}
/** Props for a panel `Description` slot (`<p>`). @internal */
export type PanelDescriptionProps = ComponentProps<'p'>
/** Props for a panel `Header` slot (`<div>`). @internal */
export type PanelHeaderProps = ComponentProps<'div'>
/** Props for a panel `Body` slot (`<div>`); scroll region. @internal */
export type PanelBodyProps = ComponentProps<'div'>
/** Props for a panel `Footer` slot (`<div>`). @internal */
export type PanelFooterProps = ComponentProps<'div'>
/** Props for a panel `Content` slot (`<div>`). @internal */
export type PanelContentProps = ComponentProps<'div'>

/**
 * The `<Overlay>` knobs every modal panel root forwards. Dialog, Sheet, and
 * Drawer each intersect this type. One capability therefore has one name and
 * one default across the family.
 *
 * @see {@link Overlay} for what each one drives.
 *
 * @internal
 */
export type PanelOverlayProps = {
	/**
	 * Lets a press on the backdrop close the panel. For a non-modal panel, it
	 * lets a press outside the panel close it.
	 * @defaultValue true
	 */
	dismissOnBackdrop?: boolean
	/**
	 * Makes the panel modal (the default). A modal panel traps focus, moves it
	 * into the panel on open, locks body scroll, and dims the page behind a
	 * blocking backdrop. Pass `false` for a transient, pointer-driven surface
	 * that leaves focus and the page alone. A hover-revealed peek is the example.
	 * Escape still closes it, and so does a press outside, unless
	 * `dismissOnBackdrop` is `false`.
	 * @defaultValue true
	 */
	modal?: boolean
	/**
	 * Paints the dimming backdrop independently of modality. A non-modal panel
	 * renders none by default; opt in to blur and dim the page behind it. The
	 * scrim stays non-interactive, so the page stays usable. A modal panel with
	 * no backdrop still closes on a press outside it, unless `dismissOnBackdrop`
	 * is `false`.
	 * @defaultValue `true`, or `false` when `modal` is `false`.
	 */
	backdrop?: boolean
	/**
	 * Element to portal into. The panel is then scoped to that element
	 * (`absolute` positioning, no body scroll lock), which has to establish a
	 * positioning context. The panel stays in the box of that element, because
	 * the overlay clips it, also during the slide. Thus the focus that moves
	 * into it does not scroll that element. A modal panel then seals only that
	 * element, and it has no `aria-modal`, because the page outside the
	 * element stays live.
	 * @defaultValue `document.body`, with full-viewport `fixed` positioning.
	 */
	container?: HTMLElement | null
	/**
	 * The element that gets the focus when the panel opens. A field that gets
	 * the focus opens the on-screen keyboard of a phone, so give it only for a
	 * field that the reader always types in first. A panel that slides in
	 * focuses it as the slide ends: at the start, it is outside the view. A
	 * field that opens the on-screen keyboard takes the focus at the open,
	 * because iOS opens the keyboard only for a focus in the press. A
	 * non-modal panel (`modal={false}`) leaves the focus alone and does not
	 * focus it. A control in the panel that has the focus at the open, such as
	 * a field with `autoFocus`, keeps it.
	 * @defaultValue the dialog: the root of the overlay, which does not move as
	 * the panel slides in. A screen reader reads its name, Tab goes to the first
	 * control, and no on-screen keyboard opens.
	 */
	initialFocus?: RefObject<HTMLElement | null>
	/**
	 * The element that gets the focus when the panel closes. Give it when the
	 * focus belongs elsewhere. Also give it when the element that had the focus
	 * as the panel opened can be gone at the close.
	 * @defaultValue the element that had the focus as the panel opened. When
	 * that element is gone, the focus goes into its nearest ancestor that is
	 * still in the page.
	 */
	returnFocusTo?: RefObject<HTMLElement | null>
}
