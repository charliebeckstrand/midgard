'use client'

import type { ComponentProps, Ref } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useControlLock } from '../../primitives/control/context'
import { useHeadless } from '../../primitives/headless/context'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { Polymorphic } from '../../primitives/polymorphic'
import { TouchTarget } from '../../primitives/touch'
import { k } from '../../recipes/kata/button'
import { LoadingSpinner } from '../loading'
import { Tooltip } from '../tooltip'
import type { TooltipProp, TooltipValue } from '../tooltip/tooltip-prop'
import { nameFromTooltip } from '../tooltip/tooltip-prop'
import { disabledProps, loadingProps, lockedProps } from './button-constants'
import { ButtonHeadless } from './button-headless'
import type { ButtonBaseProps } from './button-utilities'
import { hasTextLabel, iconName, lacksName } from './button-utilities'
import { useButtonDefaults } from './context'
import { useButtonHeldFocus } from './use-button-held-focus'

/**
 * Props for {@link Button}: visual `variant`/`color`/`size`, the `loading`
 * behavior flag, `prefix`/`suffix` adornments, and the polymorphic surface (a
 * `<button>`, or an anchor when `href` is set).
 */
export type ButtonProps = TooltipProp & ButtonBaseProps & PolymorphicProps<'button', 'prefix'>

/**
 * A button that starts an action. It renders a `<button>`, or the link that the
 * app registers when `href` is set. Without `size`, it takes the step of the nearest density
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
 * it stays in the tab order. Pass `lockable={false}` to keep it live. The lock
 * also reaches an overlay that opens from inside the scope, such as a dialog
 * that a button of a locked `Form` opens.
 *
 * A disabled button is natively disabled, except while it holds the focus. A
 * press can disable its own button, such as Next on the last page, and the
 * native `disabled` then drops the focus to the page (WCAG 2.4.3). Thus a
 * button that holds the focus when it disables keeps the focus. It is
 * `aria-disabled`, leaves the tab order, and cancels each activation. When it
 * loses the focus, it takes the native `disabled`.
 *
 * @remarks
 * Mirrors native `<button>` submission semantics. An untyped Button emits no
 * `type` attribute, so the DOM applies its native `submit` default and the
 * Button submits an enclosing `<Form>`/`<form>`. Pass `type="button"` for
 * non-submitting actions and `type="reset"` to reset.
 *
 * `tooltip` adds a tooltip. A tooltip of `true` shows the `aria-label`, so
 * IconButton and CopyButton take the prop from here.
 *
 * A button with no text label and no accessible name, such as a button that
 * holds only an icon, takes a fallback `aria-label` (WCAG 4.1.2). A text
 * `tooltip` gives the name, and the tooltip then shows that name and adds no
 * description. With no text tooltip, the name of the first `Icon` gives it,
 * such as `Chevron left` for `ChevronLeft`. The name of an icon tells its
 * shape and not its action, and it is in English, so give an `aria-label` or a
 * text `tooltip` where the shape does not tell the action.
 */
export function Button({ tooltip, ...props }: ButtonProps) {
	const named = fallbackName(props, tooltip)

	return (
		<Tooltip content={named.tooltip}>
			<ButtonElement {...props} {...(named.label !== undefined && { 'aria-label': named.label })} />
		</Tooltip>
	)
}

/**
 * The fallback name of a button with no name, and its tooltip: the text of
 * the tooltip, which then shows that name, or else the name of its icon.
 *
 * @internal
 */
function fallbackName(
	props: ButtonElementProps,
	tooltip: TooltipValue | undefined,
): { label?: string; tooltip: TooltipValue | undefined } {
	if (!lacksName(props)) return { tooltip }

	return (
		nameFromTooltip(tooltip) ?? {
			label: iconName([props.children, props.prefix, props.suffix]),
			tooltip,
		}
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
