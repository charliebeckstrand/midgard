'use client'

import type { ComponentProps, Ref } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useControlLock } from '../../primitives/control/context'
import { useHeadless } from '../../primitives/headless/context'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { Polymorphic } from '../../primitives/polymorphic'
import { TouchTarget } from '../../primitives/touch'
import type { ButtonVariants } from '../../recipes/kata/button'
import { k } from '../../recipes/kata/button'
import { LoadingSpinner } from '../loading'
import { disabledProps, loadingProps, lockedProps } from './button-constants'
import { ButtonHeadless } from './button-headless'
import type { ButtonBaseProps } from './button-utilities'
import { hasTextLabel } from './button-utilities'
import { useButtonDefaults } from './context'
import { useButtonHeldFocus } from './use-button-held-focus'

/**
 * The props of {@link ButtonElement}: the props of the button with no tooltip.
 * It takes each variant of the recipe. `flush` is one of them, and only
 * `IconButton` gives it, because it cancels the padding of an icon-only button.
 *
 * @internal
 */
export type ButtonElementProps = Omit<ButtonBaseProps, 'variant'> & {
	variant?: ButtonVariants['variant']
} & PolymorphicProps<'button', 'prefix'>

/** The element of a `Button` or an `IconButton`, which its tooltip describes. @internal */
export function ButtonElement({
	variant: variantProp,
	color: colorProp,
	size,
	className,
	children,
	href,
	ref,
	disabled = false,
	loading = false,
	lockable = true,
	prefix,
	suffix,
	type,
	onFocus,
	onBlur,
	'data-slot': slot = 'button',
	...props
}: ButtonElementProps & Pick<ComponentProps<'button'>, 'disabled'>) {
	const headless = useHeadless()

	const { variant, color } = useButtonDefaults({ variant: variantProp, color: colorProp })

	// A locked scope, such as a form that submits, makes the button inert. A link
	// leaves the page, and the lock does not reach it.
	const locked = useControlLock() && lockable && href === undefined

	const { held, focusProps } = useButtonHeldFocus(disabled && href === undefined, onFocus, onBlur)

	// The spinner takes the place of the leading content while the button loads.
	const leading = loading ? <LoadingSpinner /> : prefix

	if (headless) {
		return (
			<ButtonHeadless
				ref={ref as Ref<HTMLButtonElement> | Ref<HTMLAnchorElement> | undefined}
				href={href}
				data-slot={slot}
				className={className}
				loading={loading}
				locked={locked}
				held={held}
				type={type as ComponentProps<'button'>['type']}
				{...(props as ComponentProps<'button'>)}
				{...focusProps}
			>
				{leading}
				{children}
				{suffix}
			</ButtonHeadless>
		)
	}

	// Non-icon children count as a text label; labeled buttons use control height
	// (see `data-has-label` in the button recipe), icon-only buttons stay square.
	// A visually hidden child, such as an `sr-only` name, takes no room, so it is
	// not a label.
	const hasLabel = hasTextLabel(children)

	const classes = cn(k({ variant, color }).base, className)

	const content = (
		<TouchTarget>
			{leading}
			{/* The spinner takes the place of the icon of an icon-only button, so the
			    button keeps its square. The icon stays for assistive technology. */}
			{loading && !hasLabel ? <span className="sr-only">{children}</span> : children}
			{suffix}
		</TouchTarget>
	)

	// An explicit `size` makes the button a density scope: Polymorphic writes
	// `data-density` on the button or the link and opens the context.
	return (
		<Polymorphic
			as="button"
			ref={ref}
			href={href}
			density={size}
			data-slot={slot}
			// Always written, the recipe default included: a Kbd child sizes itself in
			// a button, and its recipe selects a parent with `data-variant`, which
			// survives a wrapper that rewrites `data-slot`.
			data-variant={variant ?? 'solid'}
			data-has-prefix={dataAttr(!!prefix)}
			data-has-suffix={dataAttr(!!suffix)}
			data-has-label={dataAttr(hasLabel)}
			className={classes}
			{...(props as ComponentProps<'button'>)}
			{...focusProps}
			type={type as ComponentProps<'button'>['type']}
			// A loading, locked, or held button stays enabled, so it keeps the focus
			// that it has. These props cancel its activation instead of `disabled`. A
			// link is never locked.
			{...(locked && lockedProps)}
			{...(held && disabledProps)}
			{...(loading && loadingProps)}
		>
			{content}
		</Polymorphic>
	)
}
