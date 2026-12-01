import type {
	MountPresenceMotion,
	MountPresencePreset,
	MountPresenceTargets,
} from './mount-presence'
import type { MountHoldState } from './use-mount'

/**
 * The motion props of a panel that a deferred {@link MountHoldState} keeps
 * present until its close lands. The panel animates between its open and closed
 * states in place. It does not enter and exit. It therefore takes no `exit`,
 * which only `AnimatePresence` reads. Both landings arrive on one
 * `onAnimationComplete`: the close that rests the hold, and the open that the
 * arrival gate reports.
 *
 * The panel is `inert` while it is closed. Outside `AnimatePresence`, the `m`
 * element does not go `inert` as it exits, and the hold hides or unmounts the
 * panel only when the close lands. Without this value, Tab can move focus into
 * the closing panel, and focus falls to the body when the panel leaves. An open
 * again during the close clears the value.
 *
 * @param preset - The preset of the recipe.
 * @param open - Whether the panel is open now.
 * @param hold - The hold of the panel. `rest` latches it on each landing.
 * @param landed - Receives each landing after the hold.
 */
export function panelMotion(
	preset: MountPresencePreset,
	open: boolean,
	hold: Pick<MountHoldState, 'rest' | 'mountedActive'>,
	landed: NonNullable<MountPresenceMotion['onAnimationComplete']>,
): MountPresenceMotion {
	return {
		...panelTargets(preset, open, hold),
		inert: !open,
		onAnimationComplete: (definition) => {
			hold.rest()

			landed(definition)
		},
	}
}

/**
 * The targets of {@link panelMotion} without its landing handler and its `inert`
 * value, for a motion element inside a panel. The panel element rests the
 * hold, so this element must not. The `inert` value of the panel also applies to
 * this element.
 *
 * @remarks
 * `initial` keys on the state that the panel mounted in, not on the policy.
 * Motion reads `initial` at its first `animateChanges`, which a held panel
 * defers until its first reveal. `false` there would stop the reveal, not the
 * mount, so the panel stays shut and does not report its landing. A panel that
 * mounted open takes `false`, so it takes its open state and plays nothing.
 * `initial` must not be the open target there. Each time the hidden Activity
 * shows again, Motion mounts the element again and sets each value to its
 * `initial` value. The open target would thus put the panel at its open height
 * at once, and the open would not animate. `false` gives Motion no value to set.
 *
 * @param preset - The preset of the recipe.
 * @param open - Whether the panel is open now.
 * @param hold - The hold of the panel. `mountedActive` names the state that it mounted in.
 */
export function panelTargets(
	preset: MountPresencePreset,
	open: boolean,
	hold: Pick<MountHoldState, 'mountedActive'>,
): MountPresenceTargets {
	return {
		initial: hold.mountedActive ? false : preset.initial,
		animate: open ? preset.animate : preset.exit,
		transition: preset.transition,
	}
}
