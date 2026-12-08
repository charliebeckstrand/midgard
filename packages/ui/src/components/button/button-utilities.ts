import type { ReactNode } from 'react'
import { Children, isValidElement } from 'react'
import type { ButtonVariants } from '../../recipes/kata/button'
import { Icon } from '../icon'

/**
 * Shared, element-agnostic half of {@link ButtonProps}: the recipe variants plus
 * the behavior flags and adornments common to the button and anchor branches.
 *
 * @internal
 */
export type ButtonBaseProps = ButtonVariants & {
	/**
	 * Swaps the leading content for a spinner, or the icon of an icon-only
	 * button, and gates activation. The button keeps its focus.
	 * @defaultValue false
	 */
	loading?: boolean
	/**
	 * Lets a locked scope, such as a `Form` while a submit runs, make the button
	 * inert. An inert button keeps its focus and its place in the tab order, and
	 * cancels each activation. Pass `false` for a button that must work while
	 * the scope is locked, such as the Cancel of a drawer. A library button that
	 * writes no field, such as a `Tab`, a `CopyButton`, or a toggle `IconButton`,
	 * passes `false` too. A button with an `href` is a link, and the lock does
	 * not reach it.
	 * @defaultValue true
	 */
	lockable?: boolean
	/** Content before the label; hidden while `loading`. */
	prefix?: ReactNode
	/** Content after the label. */
	suffix?: ReactNode
	/** The `data-slot` anchor of the button. A wrapper sets it to anchor the button as its own part. */
	'data-slot'?: string
	className?: string
}

/**
 * Whether a child reads as an icon rather than a textual label, deciding square
 * vs. control height. True for the library's `<Icon>`, a raw `<svg>`, or any
 * element carrying `data-slot="icon"`; everything else counts as a label.
 *
 * @returns `true` when `node` is an icon element, `false` otherwise.
 * @see {@link Button} for the labeled-vs-icon-only sizing branch it feeds.
 * @internal
 */
export function isIconElement(node: unknown): boolean {
	if (!isValidElement(node)) return false

	if (node.type === Icon || node.type === 'svg') return true

	const props = node.props as { 'data-slot'?: unknown }

	return props['data-slot'] === 'icon'
}

/** The `sr-only` token in a class list. @internal */
const SR_ONLY = /(?:^|\s)sr-only(?:\s|$)/

/**
 * Whether a child is visually hidden, such as an `sr-only` span that names an
 * icon-only button, or a `hidden` span that `aria-labelledby` reads. Such a
 * child takes no room, so it does not count as a label for the sizing of the
 * button.
 *
 * @returns `true` when `node` is an element with the `sr-only` class or the `hidden` attribute.
 * @internal
 */
export function isVisuallyHiddenElement(node: unknown): boolean {
	if (!isValidElement(node)) return false

	const { className, hidden } = node.props as { className?: unknown; hidden?: unknown }

	if (hidden !== undefined && hidden !== false) return true

	return typeof className === 'string' && SR_ONLY.test(className)
}

/**
 * Whether `children` hold a text label: a child that is not an icon and is not
 * visually hidden. A host with no label holds only icons, so it sizes itself as
 * a square, as an icon-only Button and an icon-only Kbd do.
 *
 * @internal
 */
export function hasTextLabel(children: ReactNode): boolean {
	return Children.toArray(children).some(
		(child) => !isIconElement(child) && !isVisuallyHiddenElement(child),
	)
}
