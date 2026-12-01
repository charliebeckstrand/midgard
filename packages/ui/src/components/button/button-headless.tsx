'use client'

import type { ComponentProps, Ref } from 'react'
import { Polymorphic } from '../../primitives/polymorphic'
import { heldDisabledProps, loadingProps, lockedProps } from './button-constants'

// Loose type at the call boundary: the public discriminated union lives on
// `ButtonProps`; this internal helper accepts the post-destructure rest and
// casts to the target element type at each spread.
type ButtonHeadlessProps = {
	href?: string
	ref?: Ref<HTMLButtonElement> | Ref<HTMLAnchorElement>
	'data-slot'?: string
	loading?: boolean
	/** Whether a locked scope makes the button inert. */
	locked?: boolean
	/** Whether the button disabled while it held the focus, and keeps the focus. */
	held?: boolean
} & Omit<ComponentProps<'button'>, 'href' | 'ref'>

/**
 * Unstyled `Button` fallback rendered under the headless provider: a bare
 * `<button>`, or the registered link when `href` is set. Drops recipe
 * classes, motion, and density resolution, and renders the content that Button
 * builds. Applies {@link loadingProps} to a loading button or anchor,
 * {@link lockedProps} to a button in a locked scope, and
 * {@link heldDisabledProps} to a disabled button that holds the focus.
 *
 * @internal
 */
export function ButtonHeadless({
	href,
	ref,
	'data-slot': slot = 'button',
	className,
	loading = false,
	locked = false,
	held = false,
	children,
	type,
	...props
}: ButtonHeadlessProps) {
	return (
		<Polymorphic
			as="button"
			ref={ref as Ref<Element> | undefined}
			href={href}
			data-slot={slot}
			className={className as string}
			{...props}
			type={type}
			{...(locked && lockedProps)}
			{...(held && heldDisabledProps)}
			{...(loading && loadingProps)}
		>
			{children}
		</Polymorphic>
	)
}
