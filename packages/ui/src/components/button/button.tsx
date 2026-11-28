'use client'

import type { ComponentProps, Ref } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useControlLock } from '../../primitives/control/context'
import { Density } from '../../primitives/density'
import { useHeadless } from '../../primitives/headless/context'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { TouchTarget } from '../../primitives/touch-target'
import { k } from '../../recipes/kata/button'
import { Link } from '../link'
import { LoadingSpinner } from '../loading'
import { TooltipWrap } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'
import { loadingProps, lockedProps } from './button-constants'
import { ButtonHeadless } from './button-headless'
import { type ButtonBaseProps, hasTextLabel } from './button-utilities'
import { useButtonDefaults } from './context'

/**
 * Props for {@link Button}: visual `variant`/`color`/`size`, the `loading`
 * behavior flag, `prefix`/`suffix` adornments, and the polymorphic surface (a
 * `<button>`, or an anchor when `href` is set).
 */
export type ButtonProps = TooltipProp & ButtonBaseProps & PolymorphicProps<'button', 'prefix'>

/**
 * A button that starts an action. It renders a `<button>`, or a `<Link>` anchor
 * when `href` is set. Without `size`, it takes the step of the nearest density
 * scope through stepped classes, and reads no density context. An explicit `size` makes
 * the button its own scope. It swaps in a `<LoadingSpinner>` while `loading`.
 * It degrades to headless output under a HeadlessProvider. An icon-only
 * control is an `IconButton`. Compose `<ButtonSkeleton>` in loading trees. A
 * button with no `variant` or `color` takes the one of the surface around it,
 * such as the soft color of an alert for its actions. The defaults of a surface
 * stop at a portal, such as a dialog that an action opens.
 *
 * A loading button stays enabled, so it keeps the focus that it has. It is
 * `aria-disabled`, leaves the tab order, and cancels each activation, the
 * submission of its form included. In a locked scope, such as a `Form` while a
 * submit runs, a button is `aria-disabled` and cancels each activation too, but
 * it stays in the tab order. Pass `lockable={false}` to keep it live.
 *
 * @remarks
 * Mirrors native `<button>` submission semantics. An untyped Button emits no
 * `type` attribute, so the DOM applies its native `submit` default and the
 * Button submits an enclosing `<Form>`/`<form>`. Pass `type="button"` for
 * non-submitting actions and `type="reset"` to reset.
 *
 * `tooltip` adds a tooltip. A tooltip of `true` shows the `aria-label`, so
 * IconButton and CopyButton take the prop from here.
 */
export function Button({ tooltip, ...props }: ButtonProps) {
	return (
		<TooltipWrap tooltip={tooltip} name={props['aria-label']}>
			<ButtonElement {...props} />
		</TooltipWrap>
	)
}

/** The props of {@link ButtonElement}: the props of the button with no tooltip. @internal */
type ButtonElementProps = ButtonBaseProps & PolymorphicProps<'button', 'prefix'>

/** The element of a {@link Button}, which its tooltip describes. @internal */
function ButtonElement({
	variant: variantProp,
	color: colorProp,
	size,
	className,
	children,
	href,
	ref,
	loading = false,
	lockable = true,
	prefix,
	suffix,
	type,
	'data-slot': slot = 'button',
	...props
}: ButtonElementProps) {
	const headless = useHeadless()

	const { variant, color } = useButtonDefaults({ variant: variantProp, color: colorProp })

	// A locked scope, such as a form that submits, makes the button inert. A link
	// leaves the page, and the lock does not reach it.
	const locked = useControlLock() && lockable && href === undefined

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
				type={type as ComponentProps<'button'>['type']}
				{...(props as ComponentProps<'button'>)}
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

	// Shared across the anchor and button renders; consumer `props` spread later
	// can still override.
	const sharedProps = {
		'data-slot': slot,
		// Always written, the recipe default included: a Kbd child sizes itself in
		// a button, and its recipe selects a parent with `data-variant`, which
		// survives a wrapper that rewrites `data-slot`.
		'data-variant': variant ?? 'solid',
		'data-density': size,
		'data-has-prefix': dataAttr(!!prefix),
		'data-has-suffix': dataAttr(!!suffix),
		'data-has-label': dataAttr(hasLabel),
	}

	const content = (
		<Density step={size}>
			{leading}
			{/* The spinner takes the place of the icon of an icon-only button, so the
			    button keeps its square. The icon stays for assistive technology. */}
			{loading && !hasLabel ? <span className="sr-only">{children}</span> : children}
			{suffix}
		</Density>
	)

	if (href !== undefined) {
		return (
			<Link
				ref={ref as Ref<HTMLAnchorElement>}
				{...sharedProps}
				href={href}
				type={type}
				className={classes}
				{...(props as Omit<ComponentProps<typeof Link>, 'href' | 'className'>)}
				{...(loading && loadingProps)}
			>
				<TouchTarget>{content}</TouchTarget>
			</Link>
		)
	}

	return (
		<button
			ref={ref as Ref<HTMLButtonElement>}
			{...sharedProps}
			className={classes}
			{...(props as Omit<ComponentProps<'button'>, 'className'>)}
			type={type}
			// A loading or locked button stays enabled, so it keeps the focus that it
			// has. These props cancel its activation instead of `disabled`.
			{...(locked && lockedProps)}
			{...(loading && loadingProps)}
		>
			<TouchTarget>{content}</TouchTarget>
		</button>
	)
}
