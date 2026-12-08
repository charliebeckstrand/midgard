'use client'

import type { ReactNode } from 'react'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { useLazyModule } from '../../hooks/use-lazy-module'
import { noop, noopSubscribe } from '../../utilities/noop'
import type { TooltipContextValue } from './context'
import { TooltipContext, TooltipTriggerContext } from './context'
import type { TooltipBaseProps, TooltipProps } from './tooltip'
import { tooltipBody } from './tooltip-body-loader'
import { isTooltipOpen, useTooltipIntent } from './use-tooltip-intent'
import type { TooltipState } from './use-tooltip-state'
import { useTooltipTriggerValue } from './use-tooltip-trigger-value'

/** A closed tooltip sets no styles on a panel, and no props on the trigger or the panel. */
const NO_STYLES = {}

/** The light state renders no surface, so it has no reference. */
const noReference = () => null

const noProps = () => ({})

/** The server has no loaded module. */
const serverModule = () => null

/** Props for {@link TooltipRoot}. @internal */
export type TooltipRootProps = TooltipBaseProps &
	Pick<TooltipProps, 'echo'> & { children: ReactNode }

/**
 * The client part of `Tooltip`: the state of a compound tooltip. It
 * chooses the light state or the loaded state as it mounts.
 * @internal
 */
export function TooltipRoot({ disabled, echo = false, children, ...props }: TooltipRootProps) {
	// The module as the tooltip mounts. A tooltip that mounts after the load
	// runs the full state from its first render, so only a tooltip that mounts
	// before the load takes the light state and the handover. The choice holds
	// for the life of the tooltip, so the tree keeps its shape. A hydration reads
	// the snapshot of the server, so it takes the light state as the server did,
	// also when the client loaded the module before the hydration.
	const mounting = useSyncExternalStore(noopSubscribe, tooltipBody.read, serverModule)

	const [module] = useState(mounting)

	// The public polarity is `disabled`; the state hook and floating-ui's own
	// hooks under it read `enabled`, so the inversion happens once, here.
	const enabled = !disabled

	return module ? (
		<module.TooltipStateRoot {...props} enabled={enabled} echo={echo}>
			{children}
		</module.TooltipStateRoot>
	) : (
		<LightTooltip {...props} enabled={enabled} echo={echo}>
			{children}
		</LightTooltip>
	)
}

/** Props for {@link LightTooltip}. */
type LightTooltipProps = Omit<TooltipRootProps, 'disabled' | 'echo'> & {
	enabled: boolean
	echo: boolean
}

/**
 * A `<Tooltip>` that mounted before the state module loaded, or that hydrated
 * server markup. It shares a closed state and records the intent of the
 * reader. On the first hover, focus, or click, or when `open` holds it, it
 * renders `TooltipStateHost` beside its children when the module is loaded. It
 * then shares the value that the host gives, with the open state of its own
 * props.
 */
function LightTooltip({ enabled, echo, children, ...props }: LightTooltipProps) {
	const { trigger = 'hover', interactive = false, open: held = false } = props

	// A tooltip that `open` holds open needs its state now.
	const module = useLazyModule(tooltipBody, enabled && held)

	// The state starts on the first hover, focus, or click, or when `open` holds
	// the tooltip, so a closed tooltip renders no state when the module loads.
	const { setReference, takeIntent, started } = useTooltipIntent({ enabled, trigger, held })

	// The loaded state, which `TooltipStateHost` gives back.
	const [state, setState] = useState<TooltipState | null>(null)

	// The host gives the state after it renders, so a render with new props
	// shares the state of the last props. The open state comes from the props of
	// this render. Thus a prop that closes the tooltip, such as the release of
	// `open`, closes it in the render that changes the content, as in
	// `TooltipStateRoot`, and the exit keeps the content of the last open render.
	const open = state !== null && isTooltipOpen(enabled, held, state.requested, state.heldDisabled)

	// The value of the host when the open states agree, so a change that the
	// screen does not show renders no consumer.
	const value = useMemo(
		() => state && (state.value.open === open ? state.value : { ...state.value, open }),
		[state, open],
	)

	// Until the state loads, the tooltip is closed. The trigger gives its node to
	// the intent listeners.
	const light = useMemo<TooltipContextValue>(
		() => ({
			open: false,
			interactive,
			takesPointer: interactive || trigger === 'hover',
			enabled,
			setReference,
			setFloating: noop,
			getReference: noReference,
			floatingStyles: NO_STYLES,
			getReferenceProps: noProps,
			getFloatingProps: noProps,
		}),
		[interactive, trigger, enabled, setReference],
	)

	const shared = value ?? light

	// The trigger reads a part with no position, so a reposition renders only the
	// panel.
	const triggerValue = useTooltipTriggerValue(shared, echo)

	// The host sits before the children, and both keep their places when the
	// host mounts, so the trigger does not mount again and keeps its focus.
	return (
		<TooltipContext value={shared}>
			{module && started && (
				<module.TooltipStateHost
					{...props}
					enabled={enabled}
					takeIntent={takeIntent}
					onState={setState}
				/>
			)}
			<TooltipTriggerContext value={triggerValue}>{children}</TooltipTriggerContext>
		</TooltipContext>
	)
}
