import type { ReactNode } from 'react'
import { isValidElement } from 'react'
import type { FloatingPlacement } from '../../primitives/floating/floating-middleware'
import { TooltipContent } from './tooltip-content'
import { TooltipName } from './tooltip-name'
import type { TooltipValue } from './tooltip-prop'
import { resolveTooltip } from './tooltip-prop'
import { TooltipRoot } from './tooltip-root'
import { TooltipTrigger } from './tooltip-trigger'

/** The options of a {@link Tooltip}: how it opens, where it sits, and its open state. */
export type TooltipBaseProps = {
	/**
	 * Preferred side/alignment of the content relative to the trigger; flips on collision.
	 * A `<side>-auto` value aligns the content to the edge of the trigger that is nearer to
	 * the edge of the viewport.
	 * @defaultValue 'top'
	 */
	placement?: FloatingPlacement
	/**
	 * What opens the tooltip. Keyboard focus opens it with each value. A focus
	 * after a touch press does not, such as the focus that a closed dialog gives
	 * back to its trigger.
	 *
	 * - `'hover'`: a mouse or pen hover. A tap does not open it, so a touch
	 *   screen shows no tooltip.
	 * - `'click'`: a click from any pointer, touch included. A mouse hover does
	 *   not open it. Use it when the tooltip must show on a touch screen, such
	 *   as an info button that a reader opens on purpose.
	 *
	 * @defaultValue 'hover'
	 * @remarks {@link TooltipBaseProps.open} is the manual trigger.
	 */
	trigger?: 'hover' | 'click'
	/**
	 * Hover open delay in milliseconds (close delay is fixed at 100ms). In a
	 * `<TooltipGroup>`, such as a `<Toolbar>`, a tooltip opens with no delay while
	 * another tooltip of the group is open or just closed.
	 * @defaultValue 250
	 */
	delay?: number
	/**
	 * Lets the content hold controls that the reader can use. Each hover tooltip
	 * stays open while the pointer travels onto its content, with or without this
	 * prop. The travel must read as deliberate: a pointer that crosses slower than
	 * 0.1 px/ms reads as a drift and closes the content.
	 * @defaultValue false
	 * @remarks Content that holds a tabbable control makes the panel a non-modal
	 * `role="dialog"`, because a tooltip must not hold interactive content. The
	 * trigger names the dialog. The dialog is not modal: Tab goes from the
	 * trigger into the panel controls and then on to the element after the
	 * trigger, and the page stays visible to assistive tech. Prose content keeps
	 * `role="tooltip"`.
	 */
	interactive?: boolean
	/**
	 * Suppresses the tooltip and closes any open instance.
	 * @defaultValue false
	 */
	disabled?: boolean
	/**
	 * Holds the tooltip open regardless of pointer, for a trigger that can't take
	 * hover, such as an SVG shape that a roving keyboard cursor drives. Releasing
	 * it hands control back to hover / focus / click; `disabled` still wins. A
	 * trigger that matches `:disabled` also wins: it closes a held tooltip, and
	 * the hold shows the tooltip again when the trigger turns enabled.
	 * @defaultValue false
	 * @remarks `false` does not hold the tooltip closed. It only releases the hold,
	 * so a hover or a focus can still open the tooltip. Use `disabled` to keep it
	 * closed.
	 */
	open?: boolean
	/**
	 * Fires when the tooltip opens or closes, whatever drove it: the hover delay, focus,
	 * or a click on a `trigger="click"` tooltip. `open`, `disabled` going
	 * true, the trigger becoming `:disabled`, and the shared overlay-close signal also
	 * report here.
	 *
	 * Observation only. The tooltip owns its open state, and {@link TooltipBaseProps.open}
	 * only holds it open. Hover cannot be driven from outside, so `open` does not pair
	 * with this callback as a controlled prop. Use this to mirror the state elsewhere,
	 * not to control it.
	 */
	onOpenChange?: (open: boolean) => void
}

/** Props for {@link Tooltip}. */
export type TooltipProps = TooltipBaseProps & {
	/**
	 * Whether the panel repeats the text of the trigger, such as the full text
	 * of a truncated label. The panel then does not describe the trigger, so a
	 * screen reader does not read the text two times. The own
	 * `aria-describedby` of the trigger stays. A `content` of `true` sets it.
	 * @defaultValue false
	 */
	echo?: boolean
	/**
	 * The value of a `tooltip` prop, which makes the tooltip a shorthand. The
	 * tooltip then puts the trigger on its child element and renders the panel
	 * itself. Empty content gives the child alone. An option in a
	 * `TooltipOptions` wins over the same prop of the tooltip.
	 * @defaultValue a compound tooltip, with no shorthand
	 */
	content?: TooltipValue
	/**
	 * The parts of a compound tooltip: a `<TooltipTrigger>` and a
	 * `<TooltipContent>`. With `content`, the element that the tooltip describes.
	 * It must put its props and its `ref` on the focusable node.
	 */
	children: ReactNode
}

/**
 * A tooltip that opens on hover or focus. It wires up floating state and shares
 * `placement` and `delay` with its `<TooltipTrigger>` and `<TooltipContent>`
 * via context.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * Opens on hover or on click, as `trigger` selects, and on keyboard
 * focus. Escape closes it. A tap does not open a hover tooltip, and a focus after a touch press
 * opens no tooltip; a tooltip that must show on a touch screen takes
 * `trigger="click"`. Stays
 * suppressed while the trigger is `:disabled` (own attribute, ancestor
 * `<fieldset disabled>`, or a disabled descendant) and dismisses on the shared
 * overlay-close signal. When the surface that sent the signal closes, a hover
 * tooltip opens again if a mouse or pen is still on the trigger. It stays
 * closed after an Escape that closed it with that surface. The panel takes `role="tooltip"`, and `<TooltipTrigger>`
 * puts `aria-describedby` on the trigger, unless `echo` is set. An `interactive` panel that holds a
 * tabbable control is a non-modal `role="dialog"` that the trigger names. The
 * trigger then carries `aria-haspopup="dialog"`, `aria-expanded`, and
 * `aria-controls`.
 *
 * The floating state loads on demand, with the panel, so a page that only
 * shows a trigger does not load Floating UI before it is interactive.
 * `<TooltipContent>` schedules the load in idle time. A tooltip that mounts
 * before the load starts its state on the first hover, focus, or click, so a
 * closed tooltip does no work when the module loads. Until then, native
 * listeners on the trigger start the load and record the intent, and the
 * state replays that intent when it takes over. A hover opens after the same
 * delay, a keyboard focus opens at once, and a click toggles. An `open`
 * tooltip starts the load and the state at once.
 *
 * With a `content` key, the tooltip is a shorthand for the `tooltip` prop of a
 * component: `<Tooltip content={tooltip}>{element}</Tooltip>`. A content of
 * `true` shows the accessible name of the element. The panel then does not
 * describe the element, so a screen reader does not read the name two times,
 * and an element with no name shows no panel. An `aria-describedby` of the
 * caller stays.
 *
 * This function has no directive and calls no hook. A static component that
 * renders it stays static, and a shorthand with no content renders its child
 * alone, with no tooltip state.
 */
export function Tooltip(props: TooltipProps) {
	const { content, children, ...options } = props

	// A key of `undefined` still selects the shorthand: a component passes its
	// `tooltip` prop through, and an absent tooltip gives the child alone.
	if (!('content' in props)) return <TooltipRoot {...options}>{children}</TooltipRoot>

	const resolved = resolveTooltip(content)

	if (!resolved || !isValidElement(children)) return children

	const { content: body, echo, size, glass, className, surfaceClassName, ...config } = resolved

	const panel = { size, glass, className, surfaceClassName }

	return (
		<TooltipRoot {...options} {...config} echo={echo || options.echo}>
			<TooltipTrigger>{children}</TooltipTrigger>
			{echo ? <TooltipName {...panel} /> : <TooltipContent {...panel}>{body}</TooltipContent>}
		</TooltipRoot>
	)
}
