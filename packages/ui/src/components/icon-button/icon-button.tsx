'use client'

import type { ComponentProps, MouseEventHandler, ReactElement, ReactNode } from 'react'
import { Children } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useControllableFlag } from '../../hooks/use-controllable'
import type { LinkProps } from '../../primitives/link/context'
import type { ButtonVariants } from '../../recipes/kata/button'
import type { ButtonElementProps } from '../button/button-element'
import { ButtonElement } from '../button/button-element'
import type { IconProps } from '../icon'
import { Icon } from '../icon'
import { Tooltip } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'
import { IconButtonSwap } from './icon-button-swap'

/** The attributes that IconButton owns. A caller cannot set them through the element props. @internal */
type OwnedAttributes =
	| 'aria-label'
	| 'aria-labelledby'
	| 'aria-pressed'
	| 'children'
	| 'color'
	| 'disabled'
	| 'prefix'
	| 'type'

/** The accessible name, which a tooltip of `true` shows. */
type IconButtonName =
	| {
			/** The accessible name. Give it or `aria-labelledby`. */
			'aria-label': string
	  }
	| {
			/** The ids of the elements whose text names the button. Give it or `aria-label`. */
			'aria-labelledby': string
	  }

/** The props that each IconButton takes, a toggle or an action. */
type IconButtonOwnProps = {
	/**
	 * The icon. It is a Lucide icon or an element, as {@link Icon} takes. A list
	 * of elements gives icons that the CSS shows one at a time, such as one icon
	 * for each layout. A toggle with a `pressedIcon` takes one icon.
	 */
	icon: IconProps['icon'] | readonly ReactElement[]
	/** Mirrors each icon in a right-to-left layout, as {@link IconProps.mirror} does. @defaultValue false */
	mirror?: boolean
	/** The palette color of the button. @defaultValue 'zinc' */
	color?: ButtonVariants['color']
	/** The density step of the button. Omit it to take the step of the nearest density scope. */
	size?: ButtonVariants['size']
	/**
	 * Shows a spinner in place of the icon, and cancels each activation. The
	 * button keeps its square and its focus.
	 * @defaultValue false
	 */
	loading?: boolean
	/**
	 * Lets a locked scope, such as a `Form` while a submit runs, make the button
	 * inert. Pass `false` for a button that writes no field, such as a view
	 * control.
	 * @defaultValue false for a toggle, which writes no field. true for an action.
	 */
	lockable?: boolean
	/** The `data-slot` anchor of the button. A wrapper sets it to anchor the button as its own part. */
	'data-slot'?: string
	className?: string
}

/**
 * The fill style of the button. `bare` and `flush` have the square icon
 * floor, so they suit a button in a field, a row, or a bar. `flush` is a
 * `bare` button whose padding takes no room, so its glyph lines up with the
 * text around it, as in a line of text. Its hit area keeps the floor. A
 * field affix pads its slot for a `bare` button, so an affix takes `bare`.
 * @defaultValue 'bare'
 */
type IconButtonVariant = ButtonVariants['variant']

/**
 * How a toggle shows its pressed state. With `pressedIcon`, the icon shows it,
 * so each variant is available. Without it, the held-down wash shows it. Only
 * `bare`, `flush`, and `plain` have a wash, so the type takes only these.
 */
type IconButtonToggleLook =
	| {
			/**
			 * The icon of the pressed state. Without it, the button shows the pressed
			 * state with the held-down wash of its variant: `data-active` on `bare`
			 * and `flush`, and the `soft` fill on `plain`. Only these variants have a
			 * wash.
			 */
			pressedIcon: IconProps['icon']
			icon: IconProps['icon']
			/**
			 * Cross-fades between `icon` and `pressedIcon`. Set false for an instant swap.
			 * @defaultValue true
			 */
			animate?: boolean
			/** {@inheritDoc IconButtonVariant} */
			variant?: IconButtonVariant
	  }
	| {
			pressedIcon?: never
			animate?: never
			/**
			 * The fill style of the button. A toggle with no `pressedIcon` shows its
			 * state with the held-down wash, which only `bare`, `flush`, and `plain`
			 * have.
			 * @defaultValue 'bare'
			 */
			variant?: 'bare' | 'flush' | 'plain'
	  }

/** The props of a toggle: the pressed state and the icon of that state. */
type IconButtonToggleProps = IconButtonToggleLook & {
	/**
	 * Controlled pressed state, reflected as `aria-pressed`. Pair it with
	 * `onPressedChange`. Each of `pressed`, `defaultPressed`, and
	 * `onPressedChange` makes the button a toggle.
	 * @defaultValue Uncontrolled, with `defaultPressed` as the first state.
	 */
	pressed?: boolean
	/**
	 * Initial pressed state when uncontrolled.
	 * @defaultValue false
	 */
	defaultPressed?: boolean
	/** Fires when the button is activated, with the next pressed state. */
	onPressedChange?: (pressed: boolean) => void
	/** A toggle is a button, not a link. */
	href?: never
	/**
	 * Disables the button but keeps the focus that it has. It is `aria-disabled`,
	 * leaves the tab order, and drops each press.
	 * @defaultValue false
	 */
	disabled?: boolean
} & Omit<ComponentProps<'button'>, OwnedAttributes | 'className'>

/**
 * How an action shows that its target is on. An action has no pressed state,
 * but `active` gives it the held-down wash, which only `bare`, `flush`, and
 * `plain` have.
 */
type IconButtonActionLook =
	| {
			active?: never
			/** {@inheritDoc IconButtonVariant} */
			variant?: IconButtonVariant
	  }
	| {
			/**
			 * Shows the held-down wash, with no `aria-pressed`. Use it on an action
			 * whose target is on, such as the trigger of a search while a query is
			 * set. A press of such a button opens a panel or runs a command, so it is
			 * not a toggle.
			 */
			active: boolean
			/**
			 * The fill style of the button. An `active` action shows its state with
			 * the held-down wash, which only `bare`, `flush`, and `plain` have.
			 * @defaultValue 'bare'
			 */
			variant?: 'bare' | 'flush' | 'plain'
	  }

/** The props of an action: a button, or a link with `href`. An action has no pressed state. */
type IconButtonActionProps = IconButtonActionLook & {
	pressed?: never
	defaultPressed?: never
	onPressedChange?: never
	pressedIcon?: never
	animate?: never
} & (
		| ({
				href?: never
				/**
				 * Disables the button but keeps the focus that it has. It is
				 * `aria-disabled`, leaves the tab order, and drops each press.
				 *
				 * @remarks Not the native `disabled`. A press can disable its own button,
				 * such as a zoom step at the last level, and a native `disabled` then drops
				 * the focus to the page (WCAG 2.4.3).
				 * @defaultValue false
				 */
				disabled?: boolean
		  } & Omit<ComponentProps<'button'>, OwnedAttributes | 'className'>)
		| ({
				/** The link target. With it, the button is the registered link. */
				href: string
				disabled?: never
		  } & Omit<LinkProps, OwnedAttributes | 'className' | 'href'>)
	)

/**
 * Props for {@link IconButton}. `AccessibleName` is required: `aria-label` or
 * `aria-labelledby`. With `pressed`, `defaultPressed`, or `onPressedChange`,
 * the button is a toggle. Without them, it is an action, and `href` makes it a
 * link.
 */
export type IconButtonProps = TooltipProp &
	IconButtonName &
	IconButtonOwnProps &
	(IconButtonToggleProps | IconButtonActionProps)

/** The props after the destructure, as one loose shape for the spread. @internal */
type IconButtonRest = Omit<
	ComponentProps<'button'>,
	Exclude<OwnedAttributes, 'aria-label' | 'aria-labelledby'>
> & {
	href?: string
	'data-slot'?: string
}

/** The props of a disabled IconButton. @internal */
const disabledProps = { 'aria-disabled': true, 'data-disabled': true, tabIndex: -1 } as const

/** The pressed state of a toggle, and the click that the button takes. @internal */
function usePress({
	pressed: pressedProp,
	defaultPressed,
	onPressedChange,
	onClick,
	disabled,
}: Pick<IconButtonToggleProps, 'pressed' | 'defaultPressed' | 'onPressedChange'> & {
	onClick: MouseEventHandler<HTMLButtonElement> | undefined
	disabled: boolean
}) {
	const toggle =
		pressedProp !== undefined || defaultPressed !== undefined || onPressedChange !== undefined

	const [pressed, setPressed] = useControllableFlag({
		value: pressedProp,
		defaultValue: defaultPressed,
		onValueChange: onPressedChange,
	})

	// The toggle is the activation the button exists to perform, so a consumer's
	// preventDefault() does not cancel it (CONVENTIONS.md §3.9).
	const toggleClick = composeEventHandlers(onClick, () => setPressed(!pressed), {
		checkForDefaultPrevented: false,
	})

	// A disabled button drops each press.
	if (disabled) return { toggle, pressed, onClick: undefined }

	return { toggle, pressed, onClick: toggle ? toggleClick : onClick }
}

/**
 * The icon content of the button. Animated: both icons ride the `prefix` slot
 * and cross-fade. Otherwise the current icon is the sole child, and `prefix`
 * stays absent.
 *
 * @internal
 */
function iconButtonContent(
	icon: IconButtonOwnProps['icon'],
	pressedIcon: IconProps['icon'] | undefined,
	pressed: boolean,
	animate: boolean,
	mirror: boolean,
): { prefix?: ReactNode; children?: ReactNode } {
	// A list of icons is never a swap: the type gives a pressed icon only one icon.
	if (isIconList(icon)) {
		return { children: Children.map(icon, (each) => <Icon icon={each} mirror={mirror} />) }
	}

	if (pressedIcon === undefined) return { children: <Icon icon={icon} mirror={mirror} /> }

	if (animate) {
		return {
			prefix: (
				<IconButtonSwap icon={icon} pressedIcon={pressedIcon} pressed={pressed} mirror={mirror} />
			),
		}
	}

	return { children: <Icon icon={pressed ? pressedIcon : icon} mirror={mirror} /> }
}

/** Whether `icon` is a list of icons. @internal */
function isIconList(icon: IconButtonOwnProps['icon']): icon is readonly ReactElement[] {
	return Array.isArray(icon)
}

/**
 * A button that shows only an icon. It is the one icon-only control of the
 * package: an action, a toggle, or a link.
 *
 * - An action, such as Close or Remove, has no pressed state.
 * - A toggle takes `pressed`, `defaultPressed`, or `onPressedChange`, and shows
 *   its state through `aria-pressed`. With `pressedIcon`, the two icons
 *   cross-fade. Without it, the button takes the held-down wash: `data-active`
 *   on `bare`, and the `soft` fill on `plain`. The wash keeps the size of the
 *   button, so a bar does not reflow when a toggle flips.
 * - A link takes `href`.
 * - An action with `active` takes the held-down wash with no `aria-pressed`,
 *   for a button whose target is on, such as a search trigger with a query.
 *
 * `tooltip` adds a tooltip, as on `Button`. A tooltip of `true` shows the
 * `aria-label`. A group of icon buttons puts the tooltip across the axis that
 * the group runs along (`{ content: true, placement: 'right' }`), so it does
 * not cover the next button. `disabled` keeps the focus that the button has: the
 * button is `aria-disabled`, leaves the tab order, and drops each press.
 *
 * @remarks
 * A toggle keeps one accessible name, and `aria-pressed` gives its state. Do not
 * change the name with the state, such as "Show" and "Hide": a screen reader then
 * reads the state two times (the APG toggle-button pattern).
 *
 * A consumer `onClick` runs before the toggle. Its `preventDefault()` does not
 * cancel the toggle, because the toggle is the activation of the button
 * (CONVENTIONS.md §3.9).
 *
 * Rest props reach the button before the wiring that this component owns, so
 * a caller can stamp the state of its own control, such as `aria-expanded` on a
 * control that discloses a panel. A wrapper, such as `CopyButton`, can give its
 * own `data-slot`.
 */
export function IconButton(props: IconButtonProps) {
	const {
		icon,
		pressedIcon,
		pressed: pressedProp,
		defaultPressed,
		onPressedChange,
		animate = true,
		mirror = false,
		variant = 'bare',
		disabled = false,
		lockable,
		active = false,
		onClick: onClickProp,
		tooltip,
		...rest
	} = props as IconButtonOwnProps &
		Omit<IconButtonToggleProps, 'href' | keyof IconButtonToggleLook> & {
			active?: boolean
			pressedIcon?: IconProps['icon']
			animate?: boolean
			variant?: IconButtonVariant
		} & TooltipProp &
		IconButtonRest

	const { toggle, pressed, onClick } = usePress({
		pressed: pressedProp,
		defaultPressed,
		onPressedChange,
		onClick: onClickProp,
		disabled,
	})

	// A toggle with a pressed icon shows its state by the icon. A toggle with one
	// icon shows it by the held-down wash, as an `active` action does.
	const swapIcon = toggle ? pressedIcon : undefined

	const held = toggle ? pressed && swapIcon === undefined : active

	const { prefix, children } = iconButtonContent(icon, swapIcon, pressed, animate, mirror)

	// An icon button always has a name, so the tooltip wraps the element of the
	// button with no fallback name, as `Button` does for a named button.
	return (
		<Tooltip content={tooltip}>
			<ButtonElement
				lockable={lockable ?? !toggle}
				data-slot="icon-button"
				{...(rest as ButtonElementProps)}
				type={rest.href === undefined ? 'button' : undefined}
				variant={held && variant === 'plain' ? 'soft' : variant}
				data-active={dataAttr(held && (variant === 'bare' || variant === 'flush'))}
				aria-pressed={toggle ? pressed : undefined}
				// A disabled button keeps the focus that it has, but Tab goes past it, as
				// it goes past a native disabled button. Only `disabled` writes these
				// props, so the props of a lock that the caller spreads stay.
				{...(disabled && disabledProps)}
				// One handler serves the button and the link.
				onClick={onClick as MouseEventHandler<HTMLElement> | undefined}
				prefix={prefix}
			>
				{children}
			</ButtonElement>
		</Tooltip>
	)
}
