/**
 * Which palette slot each overlay child of the plat paints in, continuing the
 * fixed categorical order after the region categories.
 *
 * Held apart from the plat, because a group is one entry rather than one mark.
 * The rule that its members share a color makes a merged entry read as one
 * thing, and the rule is a fact about the order, not about the assembly.
 */

import { paletteSlot } from '../../../../plot/color/palette'
import type { MapSeriesColor } from '../../../../recipes/kata/map'

/**
 * The slot color each child of the plat paints in, in the order of the children.
 *
 * The order advances per legend entry, not per mark. A group's first member
 * claims the slot and its siblings read that same color back. A zone and the
 * depot inside it, both children of the plat, therefore never sit under one
 * label in two colors. A group never eats a palette slot per member. An
 * explicit `color` still occupies its position, so naming one mark's color
 * never shifts what its siblings take.
 *
 * @param children - The children, in their order, each with its `group` and its `color`.
 * @param offset - How many slots the region categories already hold.
 * @internal
 */
export function overlaySlotColors(
	children: readonly { group?: string | undefined; color?: MapSeriesColor | undefined }[],
	offset: number,
): MapSeriesColor[] {
	// What each group has already claimed, so a later member reads the color its
	// first one set rather than drawing a slot of its own.
	const claimed = new Map<string, MapSeriesColor>()

	let slot = offset

	return children.map(({ group, color }) => {
		const held = group === undefined ? undefined : claimed.get(group)

		if (held !== undefined) return held

		const own = color ?? paletteSlot(slot)

		slot++

		if (group !== undefined) claimed.set(group, own)

		return own
	})
}
