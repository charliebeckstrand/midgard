'use client'

import type { PolymorphicProps } from '../../primitives/polymorphic'
import { Tooltip } from '../tooltip'
import type { TooltipProp, TooltipValue } from '../tooltip/tooltip-prop'
import { nameFromTooltip } from '../tooltip/tooltip-prop'
import type { ButtonElementProps } from './button-element'
import { ButtonElement } from './button-element'
import type { ButtonBaseProps } from './button-utilities'
import { iconName, lacksName } from './button-utilities'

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
 * the button its own scope. It swaps in a `<Loading>` while `loading`.
 * It degrades to headless output under a HeadlessProvider. An icon-only
 * control is an `IconButton`. Compose `<ButtonSkeleton>` in loading trees. A
 * button with no `variant` or `color` takes the one of the surface around it,
 * such as the soft color of an alert for its actions. The defaults of a surface
 * stop at a portal, such as a dialog that an action opens.
 *
 * A `flush` button has the look of a `bare` one, and its padding takes no room.
 * Its label thus lines up with the content above and below it, and the button
 * sits in a line of text as a word. Its wash and its focus ring paint over the
 * space around it. A box that clips, such as the scrolling body of a drawer,
 * cuts them at its edge. Give that box more padding, or give the button a margin
 * class such as `my-0`, which puts the room of that axis back.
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
 * CopyButton takes the prop from here, and IconButton takes the same prop.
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
