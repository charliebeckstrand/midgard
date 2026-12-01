'use client'

import type { HTMLMotionProps } from 'motion/react'
import { type ReactNode, useEffect, useRef } from 'react'
import { MotionRoot } from '../motion'
import { useMotionHeightHost } from '../motion/context'
import { MountHold } from './mount-hold'
import { MountKeepValues } from './mount-keep-values'
import { panelMotion, panelTargets } from './mount-presence-motion'
import type { MountHoldState } from './use-mount'

/** The Motion props of an animated `div`. */
type DivMotion = HTMLMotionProps<'div'>

/**
 * The preset of a recipe that a disclosure panel animates with: its closed
 * start, its open and closed targets, and its transition.
 *
 * @internal
 */
export type MountPresencePreset = {
	initial: NonNullable<DivMotion['initial']>
	animate: NonNullable<DivMotion['animate']>
	exit: NonNullable<DivMotion['exit']>
	transition: NonNullable<DivMotion['transition']>
}

/**
 * The props of a motion element inside a panel, such as content that moves in
 * the panel.
 *
 * @internal
 */
export type MountPresenceTargets = Pick<DivMotion, 'initial' | 'animate' | 'exit' | 'transition'>

/**
 * The props that `MountPresence` gives to the motion element of a panel.
 *
 * @internal
 */
export type MountPresenceMotion = MountPresenceTargets &
	Pick<DivMotion, 'inert' | 'onAnimationStart' | 'onAnimationComplete'>

/** Props for {@link MountPresence}. */
export type MountPresenceProps = {
	/** Whether the panel is open now. */
	open: boolean
	/** The panel's hold, from a deferred `useMountHold`. */
	hold: MountHoldState
	/** The enter/exit preset of the recipe of the panel. */
	preset: MountPresencePreset
	/** Name for the Activity boundary of a held panel, surfaced in React DevTools. */
	name: string
	/** The arrival gate's completion handler, if the panel has one. */
	onAnimationComplete?: MountPresenceMotion['onAnimationComplete']
	/**
	 * Renders the panel. Spread `motionProps` onto the motion element of the
	 * panel. `targets` gives the props of a motion element inside the panel from
	 * its own preset, such as content that moves in the panel.
	 */
	children: (
		motionProps: MountPresenceMotion,
		targets: (preset: MountPresencePreset) => MountPresenceTargets,
	) => ReactNode
}

/**
 * Tells the enclosing height motion host when the height of the panel moves.
 * Motion notifies a start for each target and a landing only for the target that
 * lands, because a target that a new one stops does not land. The panel thus
 * holds one move from its first start to the next landing.
 */
function useHeightMove() {
	const host = useMotionHeightHost()

	const end = useRef<(() => void) | null>(null)

	// A panel that unmounts, or moves to another host, in the middle of a motion ends its move.
	useEffect(() => {
		if (host === null) return

		return () => {
			end.current?.()

			end.current = null
		}
	}, [host])

	return {
		start: () => {
			if (host !== null && end.current === null) end.current = host.move()
		},
		land: () => {
			end.current?.()

			end.current = null
		},
	}
}

/**
 * The animated presence of a disclosure panel under a `mount` policy.
 *
 * The panel animates between its open and closed states in place, through
 * {@link panelMotion}, under every policy. The close keeps the panel present
 * until it lands, because `display: none` and an unmount cannot animate. The
 * landing then rests the hold: a held panel drops into the hidden Activity of
 * {@link MountHold}, and an `active` panel unmounts.
 *
 * When an enclosing `<Activity>` shows an open panel again, the panel keeps its
 * open values and does not play its open again ({@link MountKeepValues}). A held
 * panel gets the keep from {@link MountHold}. An unheld panel gets it here, for
 * an `<Activity>` of the consumer.
 *
 * The panel tells the enclosing height motion host when its height moves, so a
 * `fit` drawer follows the motion and does not travel on top of it.
 *
 * @internal
 */
export function MountPresence({
	open,
	hold,
	preset,
	name,
	onAnimationComplete,
	children,
}: MountPresenceProps) {
	const move = useHeightMove()

	const landed: NonNullable<MountPresenceMotion['onAnimationComplete']> = (definition) => {
		move.land()

		onAnimationComplete?.(definition)
	}

	if (!hold.present) return null

	const panel = children(
		{ ...panelMotion(preset, open, hold, landed), onAnimationStart: move.start },
		(inner) => panelTargets(inner, open, hold),
	)

	return (
		<MotionRoot>
			<MountHold hold={hold} name={name}>
				{hold.held ? panel : <MountKeepValues>{panel}</MountKeepValues>}
			</MountHold>
		</MotionRoot>
	)
}
