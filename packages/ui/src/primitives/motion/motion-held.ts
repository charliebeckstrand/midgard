import type { MountHoldState } from '../mount/use-mount'

/**
 * The recipe preset a disclosure panel animates with: the `AnimatePresence`
 * enter/exit triple plus its transition.
 */
export type HeldMotionPreset = {
	initial: object
	animate: object
	exit: object
	transition: object
}

/**
 * Motion props for a panel a deferred {@link MountHoldState} keeps mounted. Held, it
 * animates between its open and closed states in place rather than entering and
 * exiting. It therefore takes no `exit`, which only `AnimatePresence` reads.
 * Both landings arrive on one `onAnimationComplete`: the close that rests the
 * hold, and the open the arrival gate reports.
 *
 * The panel is `inert` while it is closed. Outside `AnimatePresence`, the `m`
 * element does not go `inert` as it exits, and the hold hides the panel only
 * when the close lands. Without this value, Tab can move focus into the closing
 * panel, and focus falls to the body when the panel goes hidden. An open again
 * during the close clears the value.
 *
 * @remarks
 * `initial` keys on the state the panel mounted in, not on the policy. Motion
 * reads `initial` at its first `animateChanges`, which a held panel defers until
 * its first reveal. `false` there would suppress the reveal rather than the
 * mount, leaving the panel shut and its landing unreported. A panel that mounted
 * open takes `false`, so it takes its open state without playing anything.
 * `initial` must not be the open target there. Each time the hidden Activity
 * shows again, Motion mounts the element again and sets each value to its
 * `initial` value. The open target would thus put the panel at its open height
 * at once, and the open would not animate. `false` gives Motion no value to set.
 *
 * @param preset - The recipe's enter/exit preset.
 * @param open - Whether the panel is open now.
 * @param hold - The panel's hold; `rest` latches it on every landing and
 * `mountedActive` names the state it mounted in.
 * @param onAnimationComplete - The arrival gate's completion handler, if the panel has one.
 * @returns The `initial`/`animate`/`transition`/`inert`/`onAnimationComplete`
 * bag to spread onto the motion element.
 * @internal
 */
export function heldMotionProps<P extends HeldMotionPreset>(
	preset: P,
	open: boolean,
	hold: Pick<MountHoldState, 'rest' | 'mountedActive'>,
	onAnimationComplete?: (definition: unknown) => void,
): {
	initial: P['initial'] | false
	animate: P['animate'] | P['exit']
	transition: P['transition']
	inert: boolean
	onAnimationComplete: (definition: unknown) => void
} {
	return {
		...heldMotionTargets(preset, open, hold),
		inert: !open,
		onAnimationComplete: (definition) => {
			hold.rest()

			onAnimationComplete?.(definition)
		},
	}
}

/**
 * The targets of {@link heldMotionProps} without its landing handler and its
 * `inert` value. Use it for a motion element inside a held panel, for example the
 * content that moves in the panel. The panel element itself rests the hold, so
 * this element must not. The `inert` value of the panel also applies to this
 * element.
 *
 * @param preset - The recipe's enter/exit preset.
 * @param open - Whether the panel is open now.
 * @param hold - The panel's hold; `mountedActive` names the state it mounted in.
 * @returns The `initial`/`animate`/`transition` bag to spread onto the motion element.
 * @internal
 */
export function heldMotionTargets<P extends HeldMotionPreset>(
	preset: P,
	open: boolean,
	hold: Pick<MountHoldState, 'mountedActive'>,
): {
	initial: P['initial'] | false
	animate: P['animate'] | P['exit']
	transition: P['transition']
} {
	return {
		initial: hold.mountedActive ? false : preset.initial,
		animate: open ? preset.animate : preset.exit,
		transition: preset.transition,
	}
}
