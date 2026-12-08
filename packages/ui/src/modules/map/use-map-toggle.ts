'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import type { ControllableBinding } from '../../hooks/use-controllable'
import { useControllableBinding } from '../../hooks/use-controllable'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import { sameOptionalMembers } from '../../utilities/same-elements'
import { toggleItem } from '../../utilities/toggle-item'
import { whenLanded } from '../../utilities/transition-landed'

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
 * id, since the map's legend merges two entry sources. A hidden item can't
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
 * waits until each `fill` transition of the toggle in the region layer has
 * landed ({@link whenLanded}), and the entry arrives before the map
 * dims around it.
 *
 * The wait is the region wash's, because the region layer is the only thing an
 * emphasis paints a copy over. The hook reads the layer after the commit that
 * restores the entry. An overlay's marks unmount when hidden, so a toggled-on overlay has
 * nothing dimmed underneath to cover. Its toggle starts no region wash, so its
 * emphasis does not wait.
 *
 * It is skipped where there is no wash to protect: a static map, and a
 * reduced-motion reader. That reader's `motion-reduce` fallback drops the
 * transition, so the color is already there and the wait would be dead time.
 * That preference is read live rather than sampled at mount, so a change
 * mid-session takes effect on the next toggle.
 *
 * @param animate - Whether the plat animates, so a toggle has a wash to wait for.
 * @param layer - The group of the region paths, whose wash a toggle waits for.
 * @param binding - The `hiddenItems` triad of the plat: the controlled set
 * of hidden legend ids, its default, and its change report.
 * @internal
 */
export function useMapToggle(
	animate: boolean,
	layer: RefObject<Element | null>,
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

	const readReducedMotion = usePrefersReducedMotionReader()

	// The restore whose wash holds the emphasis off, or `null` for no hold. Each
	// toggle that restores an entry sets a new token, so the effect below reads
	// the layer again. The wait of an earlier toggle then cannot release the hold:
	// its cleanup cancels it, and the new read waits for each wash that still runs.
	const [washing, setWashing] = useState<{ id: string } | null>(null)

	// The restore starts the wash in the commit where the hidden set lets the id
	// go. A controlled set can commit it after the toggle, for example in a
	// transition of the parent, or never. Thus the hold starts in that commit, and
	// not in the commit of the click.
	const restored = washing !== null && !hidden.has(washing.id) ? washing : null

	useEffect(() => {
		if (restored === null) return

		return whenLanded(layer.current, 'fill', () => setWashing(null))
	}, [restored, layer])

	// One identity for the mount. Each memoized legend entry takes this handler,
	// and the handler reads the hidden set. A handler with a new identity for each
	// toggle would render every entry for a change to one.
	const toggle = useStableEvent((id: string) => {
		// Only the way back on has a wash to protect. Hiding an entry drops the
		// emphasis on its own (a hidden item can't hold one), so the hold could
		// change nothing there, and arming it would spend a read of the layer and
		// the render that ends it for a beat no one can see.
		const restoring = hidden.has(id)

		setHidden((prev) => toggleItem(prev, id))

		if (!animate || readReducedMotion() || !restoring) return

		setWashing({ id })
	})

	const shown = focus !== null && !hidden.has(focus)

	return {
		hidden,
		toggle,
		setFocus,
		emphasis: shown && restored === null ? focus : null,
	}
}
