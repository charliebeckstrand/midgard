'use client'

import { useState } from 'react'
import { type ControllableBinding, useControllableBinding } from '../../hooks/use-controllable'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import { useTimeout } from '../../hooks/use-timeout'
import { sameOptionalMembers } from '../../utilities/same-elements'
import { toggleItem } from '../../utilities/toggle-item'
import { REGION_FADE } from './engine/map-motion'

/** The legend's switchboard state, keyed by legend id. @internal */
export type MapToggle = {
	/** Legend ids toggled off. */
	hidden: ReadonlySet<string>
	/** Toggles an id on or off. It keeps one identity for the mount. */
	toggle: (id: string) => void
	/** Moves the legend emphasis (`null` clears it). */
	setFocus: (id: string | null) => void
	/** The emphasized id while it is still visible; other marks dim against it. */
	emphasis: string | null
}

/** The hidden set when the caller gives none. */
const NO_IDS: ReadonlySet<string> = new Set()

/**
 * Owns the map legend's interactions. It tracks which entries (region
 * categories and overlays alike) are toggled off, and which one a hovered or
 * focused legend entry emphasizes. The chart's series switchboard re-keyed by string
 * id, since the map's legend merges two entry sources. A hidden entry can't
 * hold the emphasis: dimming everything against an invisible entry would
 * read as a broken map.
 *
 * @remarks Nor can an entry still arriving. Under `animate` a toggled-on entry
 * washes its color back in, and an emphasis covers that wash the moment it
 * lands. The layer recedes and the emphasized marks redraw above it at full
 * strength, painted at the color the marks beneath are still traveling to. The
 * toggle that turned it on is also the click that put the pointer on its legend
 * entry, so the two always coincide.
 *
 * Without a wait, the wash is never seen in that direction. A toggle off clears
 * the emphasis by hiding the entry, so it plays in the open. So the emphasis
 * waits out one fade, and the entry arrives before the map dims around it.
 *
 * The wait is the region wash's, because the region layer is the only thing an
 * emphasis paints a copy over. An overlay's marks unmount when hidden, so a
 * toggled-on overlay has nothing dimmed underneath to cover. It rides the same
 * wait only because one legend drives both.
 *
 * It is skipped where there is no wash to protect: a static map, and a
 * reduced-motion reader. That reader's `motion-reduce` fallback drops the
 * transition, so the color is already there and the wait would be dead time.
 * That preference is read live rather than sampled at mount, so a change
 * mid-session takes effect on the next toggle.
 *
 * @param animate - Whether the plat animates, so a toggle has a wash to wait for.
 * @param binding - The `hiddenEntries` triad of the plat: the controlled set
 * of hidden legend ids, its default, and its change report.
 * @internal
 */
export function useMapToggle(
	animate: boolean,
	binding?: ControllableBinding<ReadonlySet<string>>,
): MapToggle {
	// Held by content, so a controlled set that is new on each render of the
	// caller keeps one identity while its ids stay the same.
	const controlled = useStableValue(binding?.value, sameOptionalMembers)

	const [hidden, setHidden] = useControllableBinding(
		binding && { ...binding, value: controlled },
		NO_IDS,
	)

	const [focus, setFocus] = useState<string | null>(null)

	const reducedMotion = usePrefersReducedMotion()

	const washes = animate && !reducedMotion

	/** Whether a toggle's wash is still running, holding the emphasis off. */
	const [washing, setWashing] = useState(false)

	// Re-armed per toggle rather than keyed off the flag, so toggling twice inside
	// one fade holds for the second wash instead of clearing on the first one's
	// timer. The wheel settle in `use-map-zoom` re-arms the same way.
	const settle = useTimeout()

	// One identity for the mount. Each memoized legend entry takes this handler,
	// and the handler reads the hidden set. A handler with a new identity for each
	// toggle would render every entry for a change to one.
	const toggle = useStableEvent((id: string) => {
		// Only the way back on has a wash to protect. Hiding an entry drops the
		// emphasis on its own (a hidden entry can't hold one), so the hold could
		// change nothing there, and arming it would spend a timer and the render
		// that ends it for a beat no one can see.
		const restoring = hidden.has(id)

		setHidden((prev) => toggleItem(prev, id))

		if (!washes || !restoring) return

		setWashing(true)

		settle.set(() => setWashing(false), REGION_FADE.duration * 1000)
	})

	const shown = focus !== null && !hidden.has(focus)

	return {
		hidden,
		toggle,
		setFocus,
		emphasis: shown && !washing ? focus : null,
	}
}
