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
export type ButtonBaseProps = Omit<ButtonVariants, 'variant'> & {
	/**
	 * The fill style of the button. `flush` is not one, because it cancels the
	 * padding of an icon-only button: an `IconButton` takes it.
	 * @defaultValue 'solid'
	 */
	variant?: Exclude<ButtonVariants['variant'], 'flush'>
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

/** The props that can name a button. @internal */
type NameProps = {
	children?: ReactNode
	prefix?: ReactNode
	suffix?: ReactNode
	'aria-label'?: string
	'aria-labelledby'?: string
	title?: string
	'aria-hidden'?: boolean | 'true' | 'false'
}

/**
 * Whether a child names the button with no text that shows: an `sr-only`
 * child, an `Icon` with a `label`, or an element with an `aria-label` or a
 * `title`.
 *
 * @internal
 */
function namesButton(node: unknown): boolean {
	if (!isValidElement(node)) return false

	const props = node.props as {
		'aria-label'?: unknown
		title?: unknown
		label?: unknown
		hidden?: unknown
	}

	// A `hidden` child adds nothing to the name unless an `aria-labelledby`
	// names it, and `lacksName` reads that prop first.
	if (isVisuallyHiddenElement(node)) return props.hidden === undefined || props.hidden === false

	if (node.type === Icon && props.label) return true

	return Boolean(props['aria-label']) || Boolean(props.title)
}

/** The `displayName` of a component, such as `ChevronLeft` for a Lucide icon. @internal */
function displayName(type: unknown): string | undefined {
	if (typeof type !== 'function' && (typeof type !== 'object' || type === null)) return undefined

	const name = (type as { displayName?: unknown }).displayName

	return typeof name === 'string' && name !== '' ? name : undefined
}

/**
 * The name of the first `Icon` in `nodes`, from the `displayName` of its icon
 * component, as words in sentence case: `ChevronLeft` gives `Chevron left`.
 * Lucide sets a `displayName` on each icon, so the name stays in a minified
 * build. An icon with no `displayName`, such as a plain `<svg>`, gives no name.
 *
 * @internal
 */
export function iconName(nodes: ReactNode): string | undefined {
	for (const node of Children.toArray(nodes)) {
		if (!isValidElement(node) || node.type !== Icon) continue

		const { icon } = node.props as { icon?: unknown }

		const name = displayName(isValidElement(icon) ? icon.type : icon)

		if (name === undefined) continue

		const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()

		return words.charAt(0).toUpperCase() + words.slice(1)
	}

	return undefined
}

/**
 * Whether an icon-only button has no accessible name. A button has a name when
 * it holds a text label in `children`, `prefix`, or `suffix`, has an `aria-label`, an `aria-labelledby`, or a
 * `title`, or holds a child that names it with no text that shows (see
 * {@link namesButton}). A `<label>` that names the button from outside is not
 * in the props, so a button that only such a label names reads as unnamed. A
 * button that `aria-hidden` hides needs no name.
 *
 * @internal
 */
export function lacksName(props: NameProps): boolean {
	if (props['aria-hidden'] === true || props['aria-hidden'] === 'true') return false

	if (props['aria-label'] || props['aria-labelledby'] || props.title) return false

	if (hasTextLabel([props.children, props.prefix, props.suffix])) return false

	return !Children.toArray([props.children, props.prefix, props.suffix]).some(namesButton)
}
